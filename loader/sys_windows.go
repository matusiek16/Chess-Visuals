//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"unsafe"
)

type Browser struct {
	ID, Name, Exe, ExtURL string
}

func syscallDLL(name string) *syscall.LazyDLL { return syscall.NewLazyDLL(name) }

var (
	kernel32 = syscall.NewLazyDLL("kernel32.dll")
	user32   = syscall.NewLazyDLL("user32.dll")
)

func exeName() string { return "ChessEssentialsLoader.exe" }

// the exe is built as a GUI program (no window in the background); the menu gets its own console
func attachConsole() {
	kernel32.NewProc("AllocConsole").Call()
	if f, err := os.OpenFile("CONOUT$", os.O_RDWR, 0); err == nil {
		os.Stdout, os.Stderr = f, f
	}
	if f, err := os.OpenFile("CONIN$", os.O_RDWR, 0); err == nil {
		os.Stdin = f
	}
	kernel32.NewProc("SetConsoleOutputCP").Call(65001)
	kernel32.NewProc("SetConsoleCP").Call(65001)
	t, _ := syscall.UTF16PtrFromString("Chess Essentials Loader")
	kernel32.NewProc("SetConsoleTitleW").Call(uintptr(unsafe.Pointer(t)))
}

func singleInstance() bool {
	// the old name on purpose: an updater from before the rename and a new one never run side by side
	name, _ := syscall.UTF16PtrFromString("Local\\ChessVisualsLoaderUpdater")
	h, _, err := kernel32.NewProc("CreateMutexW").Call(0, 0, uintptr(unsafe.Pointer(name)))
	return h != 0 && err != syscall.Errno(183) // ERROR_ALREADY_EXISTS
}

func hidden(cmd *exec.Cmd) *exec.Cmd {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
	return cmd
}

func detectBrowsers() []Browser {
	pf, pf86, la := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LOCALAPPDATA")
	cands := []struct {
		id, name, url string
		paths         []string
	}{
		{"chrome", "Google Chrome", "chrome://extensions", []string{
			filepath.Join(pf, `Google\Chrome\Application\chrome.exe`), filepath.Join(pf86, `Google\Chrome\Application\chrome.exe`),
			filepath.Join(la, `Google\Chrome\Application\chrome.exe`)}},
		{"edge", "Microsoft Edge", "edge://extensions", []string{
			filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`), filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`)}},
		{"brave", "Brave", "brave://extensions", []string{
			filepath.Join(pf, `BraveSoftware\Brave-Browser\Application\brave.exe`), filepath.Join(pf86, `BraveSoftware\Brave-Browser\Application\brave.exe`),
			filepath.Join(la, `BraveSoftware\Brave-Browser\Application\brave.exe`)}},
		{"opera", "Opera", "opera://extensions", []string{
			filepath.Join(la, `Programs\Opera\opera.exe`), filepath.Join(pf, `Opera\opera.exe`)}},
		{"operagx", "Opera GX", "opera://extensions", []string{
			filepath.Join(la, `Programs\Opera GX\opera.exe`)}},
		{"vivaldi", "Vivaldi", "vivaldi://extensions", []string{
			filepath.Join(la, `Vivaldi\Application\vivaldi.exe`), filepath.Join(pf, `Vivaldi\Application\vivaldi.exe`)}},
		{"chromium", "Chromium", "chrome://extensions", []string{
			filepath.Join(la, `Chromium\Application\chrome.exe`)}},
	}
	var out []Browser
	for _, c := range cands {
		for _, p := range c.paths {
			if _, err := os.Stat(p); err == nil {
				out = append(out, Browser{c.id, c.name, p, c.url})
				break
			}
		}
	}
	return out
}

func openURL(b Browser, url string) { _ = exec.Command(b.Exe, url).Start() }
func openFolder(dir string)         { _ = exec.Command("explorer.exe", dir).Start() }

func copyToClipboard(s string) {
	u, err := syscall.UTF16FromString(s)
	if err != nil {
		return
	}
	if r, _, _ := user32.NewProc("OpenClipboard").Call(0); r == 0 {
		return
	}
	defer user32.NewProc("CloseClipboard").Call()
	user32.NewProc("EmptyClipboard").Call()
	size := uintptr(len(u) * 2)
	h, _, _ := kernel32.NewProc("GlobalAlloc").Call(0x0002, size) // GMEM_MOVEABLE
	if h == 0 {
		return
	}
	p, _, _ := kernel32.NewProc("GlobalLock").Call(h)
	if p == 0 {
		return
	}
	kernel32.NewProc("RtlMoveMemory").Call(p, uintptr(unsafe.Pointer(&u[0])), size)
	kernel32.NewProc("GlobalUnlock").Call(h)
	user32.NewProc("SetClipboardData").Call(13, h) // CF_UNICODETEXT
}

const runKey = `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`

// the entry from before the rename ("ChessVisualsLoader") is always removed, so the loader never starts twice
func setRunAtLogin(exe string) error {
	_ = hidden(exec.Command("reg", "delete", runKey, "/v", "ChessVisualsLoader", "/f")).Run()
	return hidden(exec.Command("reg", "add", runKey, "/v", "ChessEssentialsLoader", "/t", "REG_SZ", "/d", `"`+exe+`" --silent`, "/f")).Run()
}
func removeRunAtLogin() error {
	_ = hidden(exec.Command("reg", "delete", runKey, "/v", "ChessVisualsLoader", "/f")).Run()
	return hidden(exec.Command("reg", "delete", runKey, "/v", "ChessEssentialsLoader", "/f")).Run()
}
func startBackground(exe string) { _ = hidden(exec.Command(exe, "--silent")).Start() }

// Polish Windows: the user's UI language has primary language id 0x15 (LANG_POLISH)
func systemPolish() bool {
	id, _, _ := syscallDLL("kernel32.dll").NewProc("GetUserDefaultUILanguage").Call()
	return id&0x3ff == 0x15
}
