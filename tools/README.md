# Build (nie jest potrzebny do używania rozszerzenia)

`ui.css` i `icons.js` są już zbudowane. Po zmianie klas w HTML/JS:

    npm i tailwindcss@4 @tailwindcss/cli@4 daisyui@5 lucide-static
    npx @tailwindcss/cli -i tools/ui.src.css -o ui.css --minify
    node tools/build-icons.mjs node_modules/lucide-static/icons
