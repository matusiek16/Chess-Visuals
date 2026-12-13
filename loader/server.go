package main

// The window: an HTML page in the extension's style (web/), talking to this local API.
// The server listens on 127.0.0.1 only, on a random port; every API call needs the random token,
// so other web pages cannot drive it.

import (
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed web
var webFS embed.FS

type uiServer struct {
	mu       sync.Mutex // one update/check at a time
	token    string
	lastBeat time.Time
	latest   *source
}

type browserState struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Exe      string `json:"exe"`
	Selected bool   `json:"selected"`
	Added    bool   `json:"added"`
}

type stateResp struct {
	LoaderVersion string         `json:"loaderVersion"`
	Repo          string         `json:"repo"`
	Browsers      []browserState `json:"browsers"`
	Installed     string         `json:"installed"`
	InstalledRef  string         `json:"installedRef"`
	Latest        string         `json:"latest"`
	LatestRef     string         `json:"latestRef"`
	UpdateReady   bool           `json:"updateReady"`
	AutoUpdate    bool           `json:"autoUpdate"`
	Folder        string         `json:"folder"`
	LastCheck     int64          `json:"lastCheck"`
	Log           []string       `json:"log"`
}

func (s *uiServer) state() stateResp {
	c := loadConfig()
	r := stateResp{LoaderVersion: loaderVersion, Repo: c.Repo, Installed: c.InstalledVersion, InstalledRef: c.InstalledRef,
		AutoUpdate: c.AutoUpdate, Folder: extDir(), LastCheck: c.LastCheck}
	for _, b := range detectBrowsers() {
		r.Browsers = append(r.Browsers, browserState{b.ID, b.Name, b.Exe, contains(c.Browsers, b.ID), contains(c.Added, b.ID)})
	}
	if s.latest != nil {
		r.Latest, r.LatestRef = s.latest.Label, s.latest.Ref
		r.UpdateReady = c.InstalledRef != "" && s.latest.Ref != c.InstalledRef
	}
	if b, err := os.ReadFile(filepath.Join(baseDir(), "loader.log")); err == nil {
		lines := strings.Split(strings.TrimSpace(string(b)), "\n")
		if len(lines) > 30 {
			lines = lines[len(lines)-30:]
		}
		r.Log = lines
	}
	return r
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (s *uiServer) api(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("X-Token") != s.token {
		http.Error(w, "forbidden", http.StatusForbidden)
		return
	}
	var body struct {
		Repo string   `json:"repo"`
		IDs  []string `json:"ids"`
		ID   string   `json:"id"`
		On   bool     `json:"on"`
	}
	if r.Method == http.MethodPost {
		_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&body)
	}
	fail := func(err error) { writeJSON(w, 200, map[string]any{"error": err.Error(), "state": s.state()}) }
	ok := func(extra map[string]any) {
		out := map[string]any{"state": s.state()}
		for k, v := range extra {
			out[k] = v
		}
		writeJSON(w, 200, out)
	}
	c := loadConfig()
	switch strings.TrimPrefix(r.URL.Path, "/api/") {
	case "state":
		ok(nil)
	case "beat":
		s.lastBeat = time.Now()
		writeJSON(w, 200, map[string]bool{"ok": true})
	case "check":
		s.mu.Lock()
		defer s.mu.Unlock()
		src, err := latest(c.Repo)
		if err != nil {
			fail(err)
			return
		}
		s.latest = &src
		c.LastCheck = time.Now().Unix()
		saveConfig(c)
		ok(nil)
	case "update":
		s.mu.Lock()
		defer s.mu.Unlock()
		changed, err := update(&c, false)
		if err != nil {
			fail(err)
			return
		}
		c.LastCheck = time.Now().Unix()
		saveConfig(c)
		if c.InstalledRef != "" {
			s.latest = &source{Ref: c.InstalledRef, Label: shortRef(c.InstalledRef)}
		}
		ok(map[string]any{"changed": changed})
	case "reinstall":
		s.mu.Lock()
		defer s.mu.Unlock()
		c.InstalledRef = ""
		if _, err := update(&c, false); err != nil {
			fail(err)
			return
		}
		ok(map[string]any{"changed": true})
	case "repo":
		repo := normalizeRepo(body.Repo)
		if !repoRe.MatchString(repo) {
			fail(errText(tr("To nie wygląda jak repozytorium. Wpisz właściciel/nazwa albo link do github.com.", "That doesn't look like a repository. Enter owner/name or a github.com link.")))
			return
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		src, err := latest(repo)
		if err != nil {
			fail(err)
			return
		}
		if repo != c.Repo {
			c.InstalledRef = "" // a different source: install it on the next update
		}
		c.Repo, c.LastCheck = repo, time.Now().Unix()
		saveConfig(c)
		s.latest = &src
		ok(nil)
	case "browsers":
		var keep []string
		for _, b := range detectBrowsers() {
			if contains(body.IDs, b.ID) {
				keep = append(keep, b.ID)
			}
		}
		c.Browsers = keep
		saveConfig(c)
		ok(nil)
	case "add":
		b := browserByID(body.ID)
		if b == nil {
			fail(errText(tr("Nie znalazłem tej przeglądarki.", "Browser not found.")))
			return
		}
		copyToClipboard(extDir())
		openURL(*b, b.ExtURL)
		if !contains(c.Browsers, b.ID) {
			c.Browsers = append(c.Browsers, b.ID)
		}
		saveConfig(c)
		ok(map[string]any{"url": b.ExtURL})
	case "added":
		if body.On && !contains(c.Added, body.ID) {
			c.Added = append(c.Added, body.ID)
		}
		if !body.On {
			var keep []string
			for _, id := range c.Added {
				if id != body.ID {
					keep = append(keep, id)
				}
			}
			c.Added = keep
		}
		saveConfig(c)
		ok(nil)
	case "auto":
		setAutoUpdate(&c, body.On)
		ok(nil)
	case "folder":
		_ = os.MkdirAll(extDir(), 0o755)
		openFolder(extDir())
		ok(nil)
	case "copy":
		copyToClipboard(extDir())
		ok(nil)
	case "github":
		if c.Repo != "" {
			openWeb("https://github.com/" + c.Repo)
		}
		ok(nil)
	default:
		http.NotFound(w, r)
	}
}

type errText string

func (e errText) Error() string { return string(e) }

func shortRef(ref string) string {
	if len(ref) == 40 {
		return ref[:7]
	}
	return ref
}

// start the UI server; returns the page URL
func startUI() (string, *uiServer, error) {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	s := &uiServer{token: hex.EncodeToString(b)}
	sub, _ := fs.Sub(webFS, "web")
	mux := http.NewServeMux()
	mux.HandleFunc("/api/", s.api)
	files := http.FileServer(http.FS(sub))
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		files.ServeHTTP(w, r)
	}))
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", nil, err
	}
	go func() { _ = http.Serve(ln, mux) }()
	return "http://" + ln.Addr().String() + "/#t=" + s.token + "&l=" + langCode(), s, nil
}

// fallback window (browser app mode): quit when the page stops sending heartbeats
func (s *uiServer) waitForClose() {
	start := time.Now()
	for {
		time.Sleep(2 * time.Second)
		if s.lastBeat.IsZero() {
			if time.Since(start) > 60*time.Second {
				return
			}
			continue
		}
		if time.Since(s.lastBeat) > 12*time.Second {
			return
		}
	}
}
