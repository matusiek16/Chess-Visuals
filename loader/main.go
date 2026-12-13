// Chess Essentials Loader: downloads the extension from a public GitHub repository into a fixed folder,
// keeps it up to date, and helps add it to the chosen browsers ("Load unpacked").
// The extension itself notices new files in that folder and reloads (see background.js).
package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// set at build time: -ldflags "-X main.defaultRepo=owner/name"
var defaultRepo = ""

const loaderVersion = "1.2.0"
const checkEvery = 6 * time.Hour

type Config struct {
	Repo             string   `json:"repo"`
	Browsers         []string `json:"browsers"`
	InstalledRef     string   `json:"installedRef"`
	InstalledVersion string   `json:"installedVersion"`
	AutoUpdate       bool     `json:"autoUpdate"`
	LastCheck        int64    `json:"lastCheck"`
	Added            []string `json:"addedTo"`
}

var (
	apiBase = envOr("CV_API", "https://api.github.com")
	in      *bufio.Reader
	logFile io.Writer = io.Discard
)

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func baseDir() string {
	d := os.Getenv("LOCALAPPDATA")
	if d == "" {
		d, _ = os.UserConfigDir()
	}
	// installs from before the rename keep their folder: the browser loads the extension from that path
	if old := filepath.Join(d, "ChessVisuals"); dirExists(old) {
		return old
	}
	return filepath.Join(d, "ChessEssentials")
}
func dirExists(p string) bool { st, err := os.Stat(p); return err == nil && st.IsDir() }
func extDir() string     { return filepath.Join(baseDir(), "extension") }
func configPath() string { return filepath.Join(baseDir(), "loader.json") }

func loadConfig() Config {
	var c Config
	if b, err := os.ReadFile(configPath()); err == nil {
		_ = json.Unmarshal(b, &c)
	}
	if c.Repo == "" {
		c.Repo = defaultRepo
	}
	return c
}
func saveConfig(c Config) {
	_ = os.MkdirAll(baseDir(), 0o755)
	b, _ := json.MarshalIndent(c, "", "  ")
	_ = os.WriteFile(configPath(), b, 0o644)
}

func logf(format string, a ...any) {
	fmt.Fprintf(logFile, time.Now().Format("2006-01-02 15:04:05 ")+format+"\n", a...)
}

// ---------- GitHub ----------

type source struct {
	Ref   string // tag or commit sha: what is installed
	Label string
	URL   string // zip to download
}

var client = &http.Client{Timeout: 120 * time.Second}

func getJSON(url string, v any) (int, error) {
	req, _ := http.NewRequest("GET", url, nil)
	req.Header.Set("User-Agent", "ChessEssentialsLoader/"+loaderVersion)
	req.Header.Set("Accept", "application/vnd.github+json")
	res, err := client.Do(req)
	if err != nil {
		return 0, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return res.StatusCode, fmt.Errorf(tr("GitHub odpowiedział %d", "GitHub returned %d"), res.StatusCode)
	}
	return 200, json.NewDecoder(res.Body).Decode(v)
}

var repoRe = regexp.MustCompile(`^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$`)

func normalizeRepo(s string) string {
	s = strings.TrimSpace(s)
	s = strings.TrimSuffix(s, ".git")
	s = strings.TrimPrefix(s, "https://")
	s = strings.TrimPrefix(s, "http://")
	s = strings.TrimPrefix(s, "github.com/")
	s = strings.Trim(s, "/")
	parts := strings.Split(s, "/")
	if len(parts) >= 2 {
		s = parts[0] + "/" + parts[1]
	}
	return s
}

// newest version: the newest commit on the repository's default branch (main)
func latest(repo string) (source, error) {
	var info struct {
		DefaultBranch string `json:"default_branch"`
	}
	if _, err := getJSON(apiBase+"/repos/"+repo, &info); err != nil {
		if strings.Contains(err.Error(), "404") {
			return source{}, fmt.Errorf(tr("nie ma takiego publicznego repozytorium: %s", "no such public repository: %s"), repo)
		}
		return source{}, err
	}
	var commit struct {
		SHA string `json:"sha"`
	}
	if _, err := getJSON(apiBase+"/repos/"+repo+"/commits/"+info.DefaultBranch, &commit); err != nil {
		return source{}, err
	}
	short := commit.SHA
	if len(short) > 7 {
		short = short[:7]
	}
	return source{Ref: commit.SHA, Label: info.DefaultBranch + "@" + short,
		URL: apiBase + "/repos/" + repo + "/zipball/" + commit.SHA}, nil
}

func download(url string) ([]byte, error) {
	req, _ := http.NewRequest("GET", url, nil)
	req.Header.Set("User-Agent", "ChessEssentialsLoader/"+loaderVersion)
	res, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf(tr("pobieranie: HTTP %d", "download: HTTP %d"), res.StatusCode)
	}
	return io.ReadAll(io.LimitReader(res.Body, 300<<20))
}

// unpack the folder that holds manifest.json (the shallowest one) into dst
func unpack(data []byte, dst string) (string, error) {
	zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil {
		return "", fmt.Errorf(tr("uszkodzony plik zip: %w", "broken zip file: %w"), err)
	}
	root, depth := "", 1<<30
	for _, f := range zr.File {
		if filepath.Base(f.Name) == "manifest.json" && !f.FileInfo().IsDir() {
			d := strings.Count(f.Name, "/")
			if d < depth && !strings.Contains(f.Name, "node_modules/") {
				depth, root = d, strings.TrimSuffix(f.Name, "manifest.json")
			}
		}
	}
	if depth == 1<<30 {
		return "", errors.New(tr("w paczce nie ma manifest.json, to nie jest rozszerzenie", "the package has no manifest.json, it is not an extension"))
	}
	for _, f := range zr.File {
		if !strings.HasPrefix(f.Name, root) || f.FileInfo().IsDir() {
			continue
		}
		rel := strings.TrimPrefix(f.Name, root)
		if rel == "" || strings.HasPrefix(rel, ".git") || strings.HasPrefix(rel, "loader/") || strings.HasPrefix(rel, "test/") {
			continue
		}
		target := filepath.Join(dst, filepath.FromSlash(rel))
		if !strings.HasPrefix(target, filepath.Clean(dst)+string(os.PathSeparator)) {
			return "", fmt.Errorf(tr("niebezpieczna ścieżka w zipie: %s", "unsafe path in zip: %s"), f.Name)
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return "", err
		}
		rc, err := f.Open()
		if err != nil {
			return "", err
		}
		out, err := os.Create(target)
		if err != nil {
			rc.Close()
			return "", err
		}
		_, err = io.Copy(out, rc)
		rc.Close()
		out.Close()
		if err != nil {
			return "", err
		}
	}
	var m struct {
		Version string `json:"version"`
	}
	b, _ := os.ReadFile(filepath.Join(dst, "manifest.json"))
	_ = json.Unmarshal(b, &m)
	return m.Version, nil
}

// replace the extension folder's contents (the folder itself stays, it is what the browser points at)
func install(src source) (string, error) {
	data, err := download(src.URL)
	if err != nil {
		return "", err
	}
	tmp := filepath.Join(baseDir(), "extension.new")
	_ = os.RemoveAll(tmp)
	if err := os.MkdirAll(tmp, 0o755); err != nil {
		return "", err
	}
	ver, err := unpack(data, tmp)
	if err != nil {
		_ = os.RemoveAll(tmp)
		return "", err
	}
	// the stamp tells the running extension that new files arrived
	_ = os.WriteFile(filepath.Join(tmp, "loader-stamp.txt"), []byte(src.Ref), 0o644)
	dst := extDir()
	_ = os.MkdirAll(dst, 0o755)
	old, _ := os.ReadDir(dst)
	for _, e := range old {
		_ = os.RemoveAll(filepath.Join(dst, e.Name()))
	}
	if err := copyTree(tmp, dst); err != nil {
		return "", err
	}
	_ = os.RemoveAll(tmp)
	return ver, nil
}

func copyTree(src, dst string) error {
	return filepath.Walk(src, func(p string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, _ := filepath.Rel(src, p)
		t := filepath.Join(dst, rel)
		if info.IsDir() {
			return os.MkdirAll(t, 0o755)
		}
		b, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		return os.WriteFile(t, b, 0o644)
	})
}

// check and install; returns true when something new was installed
func update(c *Config, verbose bool) (bool, error) {
	if c.Repo == "" {
		return false, errors.New(tr("nie ustawiono repozytorium", "no repository set"))
	}
	src, err := latest(c.Repo)
	if err != nil {
		return false, err
	}
	c.LastCheck = time.Now().Unix()
	saveConfig(*c)
	_, statErr := os.Stat(filepath.Join(extDir(), "manifest.json"))
	if src.Ref == c.InstalledRef && statErr == nil {
		if verbose {
			fmt.Printf(tr("Masz najnowszą wersję (%s).\n", "You have the latest version (%s).\n"), label(*c))
		}
		return false, nil
	}
	if verbose {
		fmt.Printf(tr("Pobieram %s z github.com/%s…\n", "Downloading %s from github.com/%s…\n"), src.Label, c.Repo)
	}
	ver, err := install(src)
	if err != nil {
		return false, err
	}
	c.InstalledRef, c.InstalledVersion = src.Ref, ver
	saveConfig(*c)
	logf("installed %s (%s)", ver, src.Label)
	if verbose {
		fmt.Printf(tr("Zainstalowano Chess Essentials %s (%s).\n", "Installed Chess Essentials %s (%s).\n"), ver, src.Label)
	}
	return true, nil
}

func label(c Config) string {
	if c.InstalledVersion == "" {
		return tr("brak", "none")
	}
	ref := c.InstalledRef
	if len(ref) > 12 {
		ref = ref[:7]
	}
	return c.InstalledVersion + " (" + ref + ")"
}

// ---------- console ----------

func ask(prompt string) string {
	fmt.Print(prompt)
	s, _ := in.ReadString('\n')
	return strings.TrimSpace(s)
}
func yes(prompt string, def bool) bool {
	hint := tr(" [T/n] ", " [Y/n] ")
	if !def {
		hint = tr(" [t/N] ", " [y/N] ")
	}
	a := strings.ToLower(ask(prompt + hint))
	if a == "" {
		return def
	}
	return strings.HasPrefix(a, "t") || strings.HasPrefix(a, "y")
}
func pause() { ask(tr("\nNaciśnij Enter…", "\nPress Enter…")) }

func chooseRepo(c *Config) {
	for {
		def := c.Repo
		p := tr("Repozytorium GitHub z rozszerzeniem (np. nazwa/chess-visuals)", "GitHub repository with the extension (e.g. name/chess-visuals)")
		if def != "" {
			p += " [" + def + "]"
		}
		r := normalizeRepo(ask(p + ": "))
		if r == "" {
			r = def
		}
		if repoRe.MatchString(r) {
			c.Repo = r
			saveConfig(*c)
			return
		}
		fmt.Println(tr("To nie wygląda jak repozytorium. Wpisz właściciel/nazwa albo link do github.com.", "That doesn't look like a repository. Enter owner/name or a github.com link."))
	}
}

func chooseBrowsers(c *Config) {
	found := detectBrowsers()
	if len(found) == 0 {
		fmt.Println(tr("Nie znalazłem żadnej przeglądarki opartej na Chromium (Chrome, Edge, Brave, Opera, Vivaldi).", "No Chromium-based browser found (Chrome, Edge, Brave, Opera, Vivaldi)."))
		fmt.Println(tr("Rozszerzenie i tak zostanie pobrane do folderu:", "The extension will still be downloaded to the folder:"), extDir())
		return
	}
	fmt.Println(tr("\nW jakiej przeglądarce chcesz Chess Essentials?", "\nWhich browser do you want Chess Essentials in?"))
	for i, b := range found {
		mark := ""
		if contains(c.Browsers, b.ID) {
			mark = tr("  (wybrana)", "  (selected)")
		}
		fmt.Printf("  %d. %s%s\n", i+1, b.Name, mark)
	}
	for {
		a := ask(tr("Numer (kilka po przecinku, np. 1,3; Enter = 1): ", "Number (several separated by commas, e.g. 1,3; Enter = 1): "))
		if a == "" {
			a = "1"
		}
		var picked []string
		ok := true
		for _, p := range strings.Split(a, ",") {
			n, err := strconv.Atoi(strings.TrimSpace(p))
			if err != nil || n < 1 || n > len(found) {
				ok = false
				break
			}
			if !contains(picked, found[n-1].ID) {
				picked = append(picked, found[n-1].ID)
			}
		}
		if ok && len(picked) > 0 {
			c.Browsers = picked
			saveConfig(*c)
			return
		}
		fmt.Println(tr("Wpisz numery z listy.", "Enter numbers from the list."))
	}
}

func contains(xs []string, s string) bool {
	for _, x := range xs {
		if x == s {
			return true
		}
	}
	return false
}

func browserByID(id string) *Browser {
	for _, b := range detectBrowsers() {
		if b.ID == id {
			bb := b
			return &bb
		}
	}
	return nil
}

func browserNames(c Config) string {
	var n []string
	for _, id := range c.Browsers {
		if b := browserByID(id); b != nil {
			n = append(n, b.Name)
		} else {
			n = append(n, id)
		}
	}
	if len(n) == 0 {
		return tr("nie wybrano", "none selected")
	}
	return strings.Join(n, ", ")
}

// one-time step in each browser: developer mode + "Load unpacked"
func addToBrowsers(c *Config) {
	dir := extDir()
	for _, id := range c.Browsers {
		b := browserByID(id)
		if b == nil {
			continue
		}
		fmt.Printf("\n=== %s ===\n", b.Name)
		copyToClipboard(dir)
		openURL(*b, b.ExtURL)
		fmt.Printf(tr("Otwieram %s w %s.\n", "Opening %s in %s.\n"), b.ExtURL, b.Name)
		fmt.Println(tr("  1. Włącz „Tryb dewelopera” (przełącznik na stronie rozszerzeń).", "  1. Turn on \"Developer mode\" (the switch on the extensions page)."))
		fmt.Println(tr("  2. Kliknij „Załaduj rozpakowane” (Load unpacked).", "  2. Click \"Load unpacked\"."))
		fmt.Println(tr("  3. Wklej ścieżkę (Ctrl+V, jest już w schowku) i wybierz folder:", "  3. Paste the path (Ctrl+V, it's already on the clipboard) and select the folder:"))
		fmt.Println("     " + dir)
		fmt.Println(tr("Zrobisz to tylko raz. Aktualizacje trafiają do tego samego folderu, a rozszerzenie samo się przeładowuje.", "You only do this once. Updates go to the same folder and the extension reloads itself."))
		if !contains(c.Added, id) {
			c.Added = append(c.Added, id)
		}
		saveConfig(*c)
		pause()
	}
}

func setAutoUpdate(c *Config, on bool) {
	if on {
		exe, err := installSelf()
		if err == nil {
			err = setRunAtLogin(exe)
		}
		if err != nil {
			fmt.Println(tr("Nie udało się włączyć automatycznych aktualizacji:", "Could not turn on automatic updates:"), err)
			return
		}
		startBackground(exe)
	} else {
		_ = removeRunAtLogin()
	}
	c.AutoUpdate = on
	saveConfig(*c)
}

// copy this exe next to the extension, so the login entry does not depend on the Downloads folder
func installSelf() (string, error) {
	self, err := os.Executable()
	if err != nil {
		return "", err
	}
	target := filepath.Join(baseDir(), exeName())
	if strings.EqualFold(filepath.Clean(self), filepath.Clean(target)) {
		return target, nil
	}
	b, err := os.ReadFile(self)
	if err != nil {
		return "", err
	}
	_ = os.MkdirAll(baseDir(), 0o755)
	if err := os.WriteFile(target, b, 0o755); err != nil {
		// probably running in the background right now: keep the existing copy
		if _, statErr := os.Stat(target); statErr == nil {
			return target, nil
		}
		return "", err
	}
	return target, nil
}

func firstRun(c *Config) {
	fmt.Println(tr("Pierwsze uruchomienie. Ustawmy wszystko w trzech krokach.", "First run. Let's set everything up in three steps."))
	if c.Repo == "" {
		chooseRepo(c)
	} else {
		fmt.Println(tr("Repozytorium:", "Repository:"), c.Repo)
	}
	chooseBrowsers(c)
	if _, err := update(c, true); err != nil {
		fmt.Println(tr("Błąd:", "Error:"), err)
		pause()
		return
	}
	addToBrowsers(c)
	if yes(tr("\nSprawdzać aktualizacje automatycznie (przy starcie Windows i co 6 godzin)?", "\nCheck for updates automatically (at Windows startup and every 6 hours)?"), true) {
		setAutoUpdate(c, true)
		fmt.Println(tr("Włączone. Loader działa w tle bez okna i aktualizuje rozszerzenie.", "On. The loader runs in the background without a window and updates the extension."))
	}
}

func menu(c *Config) {
	for {
		auto := tr("WYŁĄCZONE", "OFF")
		if c.AutoUpdate {
			auto = tr("WŁĄCZONE", "ON")
		}
		fmt.Printf("\nChess Essentials Loader %s\n", loaderVersion)
		fmt.Println(tr("  Repozytorium:   github.com/", "  Repository:     github.com/") + c.Repo)
		fmt.Println(tr("  Przeglądarki:   ", "  Browsers:       ") + browserNames(*c))
		fmt.Println(tr("  Zainstalowane:  ", "  Installed:      ") + label(*c))
		fmt.Println("  Folder:         " + extDir())
		fmt.Println()
		fmt.Println(tr("  1. Sprawdź aktualizacje", "  1. Check for updates"))
		fmt.Println(tr("  2. Dodaj rozszerzenie do przeglądarki (jednorazowo)", "  2. Add the extension to a browser (one time)"))
		fmt.Println(tr("  3. Wybierz przeglądarki", "  3. Choose browsers"))
		fmt.Println(tr("  4. Automatyczne aktualizacje: ", "  4. Automatic updates: ") + auto)
		fmt.Println(tr("  5. Zmień repozytorium", "  5. Change repository"))
		fmt.Println(tr("  6. Otwórz folder rozszerzenia", "  6. Open the extension folder"))
		fmt.Println(tr("  7. Zainstaluj od nowa (pobierz jeszcze raz)", "  7. Reinstall (download again)"))
		fmt.Println(tr("  0. Wyjście", "  0. Exit"))
		switch ask(tr("Wybierz: ", "Choose: ")) {
		case "1":
			if _, err := update(c, true); err != nil {
				fmt.Println(tr("Błąd:", "Error:"), err)
			}
		case "2":
			addToBrowsers(c)
		case "3":
			chooseBrowsers(c)
			if yes(tr("Dodać rozszerzenie do wybranych przeglądarek teraz?", "Add the extension to the selected browsers now?"), true) {
				addToBrowsers(c)
			}
		case "4":
			setAutoUpdate(c, !c.AutoUpdate)
		case "5":
			prev := *c
			chooseRepo(c)
			c.InstalledRef = ""
			if _, err := update(c, true); err != nil {
				fmt.Println(tr("Błąd:", "Error:"), err)
				fmt.Println(tr("Zostaje poprzednie repozytorium:", "Keeping the previous repository:"), prev.Repo)
				*c = prev
				saveConfig(*c)
			}
		case "6":
			openFolder(extDir())
		case "7":
			c.InstalledRef = ""
			if _, err := update(c, true); err != nil {
				fmt.Println(tr("Błąd:", "Error:"), err)
			}
		case "0", "q", "":
			return
		}
	}
}

// background mode: no window, checks now and every few hours
func silent(once bool) {
	if !singleInstance() {
		return
	}
	_ = os.MkdirAll(baseDir(), 0o755)
	f, err := os.OpenFile(filepath.Join(baseDir(), "loader.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err == nil {
		logFile = f
		defer f.Close()
	}
	for {
		c := loadConfig()
		if !once && !c.AutoUpdate {
			return
		}
		if _, err := update(&c, false); err != nil {
			logf("update failed: %v", err)
		}
		if once {
			return
		}
		time.Sleep(checkEvery)
	}
}

func main() {
	args := os.Args[1:]
	for _, a := range args {
		switch a {
		case "--silent":
			silent(false)
			return
		case "--update":
			silent(true)
			return
		}
	}
	if contains(args, "--console") {
		consoleMain()
		return
	}
	url, srv, err := startUI()
	if err == nil && openWindow(url) {
		return // the window was closed
	}
	if err == nil && openAppWindow(url) {
		srv.waitForClose()
		return
	}
	consoleMain() // no window possible: the text menu
}

func consoleMain() {
	attachConsole()
	in = bufio.NewReader(os.Stdin)
	logFile = io.Discard
	fmt.Println("Chess Essentials Loader " + loaderVersion)
	fmt.Println(tr("Pobiera rozszerzenie z GitHuba i trzyma je aktualne. Wszystko zostaje na tym komputerze.", "Downloads the extension from GitHub and keeps it up to date. Everything stays on this computer."))
	c := loadConfig()
	if c.InstalledVersion == "" || len(c.Browsers) == 0 {
		firstRun(&c)
	} else if c.AutoUpdate {
		if _, err := update(&c, true); err != nil {
			fmt.Println(tr("Błąd:", "Error:"), err)
		}
	}
	menu(&c)
}
