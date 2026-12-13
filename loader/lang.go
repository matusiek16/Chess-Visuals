package main

import (
	"os"
	"strings"
)

// The loader speaks Polish on a Polish system and English everywhere else.
// CV_LANG=pl or CV_LANG=en overrides the detection.
var polish = detectPolish()

func detectPolish() bool {
	if v := strings.ToLower(os.Getenv("CV_LANG")); v != "" {
		return strings.HasPrefix(v, "pl")
	}
	return systemPolish()
}

func langCode() string {
	if polish {
		return "pl"
	}
	return "en"
}

// tr picks the text for the loader's language
func tr(pl, en string) string {
	if polish {
		return pl
	}
	return en
}
