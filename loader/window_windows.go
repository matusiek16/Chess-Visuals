//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"unsafe"

	"github.com/jchv/go-webview2"
)

// WebView2 must run on the thread that created it
func init() { runtime.LockOSThread() }

// a native window with the Edge WebView2 engine (built into Windows 10/11)
func openWindow(url string) bool {
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		AutoFocus: true,
		DataPath:  filepath.Join(baseDir(), "webview"),
		WindowOptions: webview2.WindowOptions{
			Title: "Chess Essentials Loader", Width: 1000, Height: 680, IconId: 1, Center: true,
		},
	})
	if w == nil {
		return false
	}
	darkTitleBar(uintptr(w.Window()))
	w.SetSize(780, 560, webview2.HintMin)
	w.Navigate(url)
	w.Run()
	w.Destroy()
	return true
}

func darkTitleBar(hwnd uintptr) {
	dwm := syscallDLL("dwmapi.dll")
	on := int32(1)
	for _, attr := range []uintptr{20, 19} { // DWMWA_USE_IMMERSIVE_DARK_MODE (new, then pre-20H1 id)
		if r, _, _ := dwm.NewProc("DwmSetWindowAttribute").Call(hwnd, attr, uintptr(unsafe.Pointer(&on)), 4); r == 0 {
			return
		}
	}
}

// without WebView2: Edge (always on Windows 10/11) in app mode, a window without tabs or address bar
func openAppWindow(url string) bool {
	pf, pf86 := os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)")
	for _, p := range []string{filepath.Join(pf86, `Microsoft\Edge\Application\msedge.exe`), filepath.Join(pf, `Microsoft\Edge\Application\msedge.exe`)} {
		if _, err := os.Stat(p); err == nil {
			return exec.Command(p, "--app="+url, "--window-size=1000,680").Start() == nil
		}
	}
	return false
}

func openWeb(url string) {
	_ = hidden(exec.Command("rundll32", "url.dll,FileProtocolHandler", url)).Start()
}
