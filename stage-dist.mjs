import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const distDir = path.resolve("dist");
const pagesDir = path.resolve("pages");

fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });
if (fs.existsSync(pagesDir)) {
	fs.cpSync(pagesDir, distDir, { recursive: true });
}
if (fs.existsSync("CNAME")) fs.copyFileSync("CNAME", path.join(distDir, "CNAME"));

for (const dir of ["styles", "scripts", "assets"]) {
	const srcDir = path.resolve(dir);
	if (fs.existsSync(srcDir)) {
		fs.cpSync(srcDir, path.join(distDir, dir), { recursive: true });
	}
}

fs.writeFileSync(path.join(distDir, ".nojekyll"), "");

// Paste partials into pages
const defaults = { description: "Learn how to make your very own Minecraft Logos!" };
for (const name of fs.readdirSync(distDir, { recursive: true })) {
	if (!name.endsWith(".html")) continue;
	const file = path.join(distDir, name);
	const html = fs.readFileSync(file, "utf8").replace(/<!--\s*include (\S+)(.*?)-->/g, (_, partial, attrs) => {
		const vars = { ...defaults };
		for (const [, key, value] of attrs.matchAll(/(\w+)="([^"]*)"/g)) vars[key] = value;
		return fs.readFileSync(path.join("partials", `${partial}.html`), "utf8").replace(/\{\{(\w+)\}\}/g, (_, key) => {
			if (!(key in vars)) throw new Error(`${name}: missing "${key}" for ${partial}`);
			return vars[key];
		});
	});
	fs.writeFileSync(file, html);
}

// Generate one stylesheet for all fonts
const fontsDir = path.join(distDir, "assets", "fonts");
const faces = new Map();
if (fs.existsSync(fontsDir)) {
	for (const name of fs.readdirSync(fontsDir, { recursive: true })) {
		if (!/\.(ttf|otf)$/i.test(name)) continue;
		const family = path.parse(name).name;
		if (faces.has(family)) throw new Error(`Two fonts are called "${family}"`);
		const url = name.split(path.sep).map(encodeURIComponent).join("/");
		faces.set(family, `@font-face {\n\tfont-family: "${family}";\n\tsrc: url("/assets/fonts/${url}");\n\tfont-weight: 100 900;\n}\n`);
	}
}
fs.writeFileSync(path.join(distDir, "styles", "fonts.css"), [...faces.values()].join("\n"));

// Warn about unused and missing files
const used = new Set();
const missing = new Set();
const allFiles = fs
	.readdirSync(distDir, { recursive: true })
	.filter((name) => fs.statSync(path.join(distDir, name)).isFile())
	.map((name) => name.split(path.sep).join("/"));
const exists = new Set(allFiles);

for (const name of allFiles) {
	if (!/\.(html|css|js)$/.test(name)) continue;
	let text = fs.readFileSync(path.join(distDir, name), "utf8");
	if (name.endsWith(".html")) text = text.replace(/<!--[\s\S]*?-->/g, "");
	if (name.endsWith(".css")) text = text.replace(/\/\*[\s\S]*?\*\//g, "");

	const patterns = [/(?:src|href)=(["'])(.*?)\1/g, /content=(["'])((?:\/|https:\/\/mctitles\.com\/).*?)\1/g, /url\(\s*(["']?)(.*?)\1\s*\)/g];
	const loose = /(["'`])([^"'`\n]+\.\w+)\1/g;
	if (name.endsWith(".js")) patterns.push(loose);

	for (const pattern of patterns) {
		for (const [, , ref] of text.matchAll(pattern)) {
			if (!ref || ref.startsWith("#")) continue;
			let target;
			try {
				const url = new URL(ref, `https://mctitles.com/${name}`);
				if (url.host !== "mctitles.com") continue;
				target = decodeURIComponent(url.pathname.slice(1));
			} catch {
				continue; // not a URL
			}
			const bare = target.replace(/\/$/, "");
			const found = [target, `${bare}.html`, bare ? `${bare}/index.html` : "index.html"].find((file) => exists.has(file));
			if (found) {
				// fonts.css lists every font, it would create references to unused fonts
				if (name !== "styles/fonts.css") used.add(found);
			} else if (pattern !== loose) {
				missing.add(`${ref} (in ${name})`);
			}
		}
	}
}

const unused = allFiles.filter((name) => !used.has(name) && !/\.html$|^(CNAME|\.nojekyll)$/.test(name));
for (const name of unused) console.warn(`Warning: unused file ${name}`);
for (const ref of missing) console.warn(`Warning: missing file ${ref}`);
console.warn(`${unused.length} unused, ${missing.size} missing`);

const cspellEntry = path.resolve("node_modules", "cspell", "bin.mjs");
if (!fs.existsSync(cspellEntry)) {
	console.warn("Warning: cspell entry not found; skipping spellcheck");
} else {
	const result = spawnSync(process.execPath, [cspellEntry, "lint", "--no-progress", "--show-context", "pages", "partials", "styles", "scripts"], {
		encoding: "utf8",
	});
	if (result.stdout) process.stdout.write(result.stdout);
	if (result.stderr) process.stderr.write(result.stderr);
	if (result.error) console.error(result.error.message);
	if (result.status !== 0) {
		console.warn(`Warning: cspell exited with code ${result.status ?? "unknown"}`);
	}
}
