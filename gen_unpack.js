const fs = require('fs');
const path = require('path');

const found = new Set();

function scanNestedNodeModules(dirPath, prefix) {
    if (!fs.existsSync(dirPath)) return;
    try {
        fs.readdirSync(dirPath).forEach(pkg => {
            if (pkg.startsWith('@')) {
                const scopedDir = path.join(dirPath, pkg);
                try {
                    fs.readdirSync(scopedDir).forEach(sub => {
                        found.add(`${prefix}${pkg}/${sub}/**`);
                        // recurse deeper
                        const deeper = path.join(scopedDir, sub, 'node_modules');
                        scanNestedNodeModules(deeper, `${prefix}${pkg}/${sub}/node_modules/`);
                    });
                } catch(e) {}
            } else if (pkg !== '.bin') {
                found.add(`${prefix}${pkg}/**`);
                // recurse deeper
                const deeper = path.join(dirPath, pkg, 'node_modules');
                scanNestedNodeModules(deeper, `${prefix}${pkg}/node_modules/`);
            }
        });
    } catch(e) {}
}

const base = path.join(__dirname, 'node_modules');

// Scan top-level deps we care about
const topLevel = [
    'whatsapp-web.js',
    'puppeteer',
    'puppeteer-core',
    '@puppeteer',
    'proxy-agent',
    'proxy-from-env',
    'debug',
    'ms',
    'ws',
    'agent-base',
    'http-proxy-agent',
    'https-proxy-agent',
    'socks-proxy-agent',
    'socks',
    'smart-buffer',
    'pac-proxy-agent',
    'pac-resolver',
    'degenerator',
    'netmask',
    'tough-cookie',
    'chromium-bidi',
    'mitt',
    'devtools-protocol',
    'urlpattern-polyfill',
    'progress',
    'extract-zip',
    'yauzl',
    'fd-slicer',
    'pend',
    'readable-stream',
    'get-stream',
    'got',
    'cacheable-request',
    'normalize-url',
    'responselike',
    'mimic-response',
    'qrcode',
    'electron-log',
    'nodemailer',
];

topLevel.forEach(pkg => {
    const pkgPath = path.join(base, pkg);
    if (fs.existsSync(pkgPath)) {
        if (pkg.startsWith('@')) {
            found.add(`node_modules/${pkg}/**`);
        } else {
            found.add(`node_modules/${pkg}/**`);
        }
        // Scan any nested node_modules inside this package
        scanNestedNodeModules(
            path.join(pkgPath, 'node_modules'),
            `node_modules/${pkg}/node_modules/`
        );
    }
});

// Also add helpers and scrapers
found.add('helpers/**');
found.add('scrapers/**');

const list = [...found].sort();
console.log('Copy this into your package.json asarUnpack:');
console.log(JSON.stringify(list, null, 2));