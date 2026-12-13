//go:build !windows

package main

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
)

// non-Windows build: only for testing the download/update logic

type Browser struct {
	ID, Name, Exe, ExtURL string
}

func exeName() string      { return "chess-essentials-loader" }
func attachConsole()       {}
func singleInstance() bool { return true }

func detectBrowsers() []Browser {
	var out []Browser
	for _, c := range []struct{ id, name, bin string }{{"chromium", "Chromium", "chromium"}, {"chrome", "Google Chrome", "google-chrome"}} {
		if p, err := exec.LookPath(c.bin); err == nil {
			out = append(out, Browser{c.id, c.name, p, "chrome://extensions"})
		}
	}
	if os.Getenv("CV_FAKE_BROWSER") != "" {
		out = append(out, Browser{"fake", "Test Browser", "/bin/true", "chrome://extensions"})
	}
	return out
}
func openURL(b Browser, url string)  { fmt.Println("[open]", b.Exe, url) }
func openFolder(dir string)          { fmt.Println("[folder]", dir) }
func copyToClipboard(s string)       { fmt.Println("[clipboard]", s) }
func setRunAtLogin(exe string) error { fmt.Println("[run at login]", exe); return nil }
func removeRunAtLogin() error        { return nil }
func startBackground(exe string)     { fmt.Println("[background]", exe) }

// tests: CV_SERVE=1 prints the page address instead of opening a window
func openWindow(url string) bool { return false }
func openAppWindow(url string) bool {
	if os.Getenv("CV_SERVE") == "" {
		return false
	}
	fmt.Println("UI:", url)
	return true
}
func openWeb(url string) { fmt.Println("[web]", url) }

func systemPolish() bool {
	for _, k := range []string{"LC_ALL", "LC_MESSAGES", "LANG"} {
		if v := os.Getenv(k); v != "" {
			return strings.HasPrefix(strings.ToLower(v), "pl")
		}
	}
	return false
}
