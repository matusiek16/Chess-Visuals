# Build (not needed to use the extension)

`ui.css` and `icons.js` are already built. After changing classes in HTML/JS:

    npm i tailwindcss@4 @tailwindcss/cli@4 daisyui@5 lucide-static
    npx @tailwindcss/cli -i tools/ui.src.css -o ui.css --minify
    node tools/build-icons.mjs node_modules/lucide-static/icons
