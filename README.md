# https://MCTitles.com

This is the MCTitles Website, a place where you can learn how to create Minecraft Style logos, and download all of the official Minecraft logos. I hope you all find this website helpful!

# Build and Staging

The build/staging script (`stage-dist.mjs`) assembles `dist/` from `pages/`, `partials/`, `styles/`, `scripts/`, and `assets/`, generates `styles/fonts.css`, and warns about unused or missing asset references. It helps keep the repo clean and free of duplicate/bad code.

This means the website must be built before all of its references will work correctly. However it stays as fully vanilla html/js/css.
