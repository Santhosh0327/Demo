const fs = require('fs');
const path = require('path');

const srcDir = 'C:\\Users\\RamaLinga Reddy\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default';
const destDir = path.join(process.env.TEMP, 'audit_edge_profile', 'Default');

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      try {
        fs.copyFileSync(srcPath, destPath);
        // console.log('Copied:', entry.name);
      } catch (err) {
        // file might be locked by running Edge (e.g. LOCK file)
        console.log('Skipped/locked file:', entry.name, err.message);
      }
    }
  }
}

console.log('Copying IndexedDB...');
copyDirRecursive(path.join(srcDir, 'IndexedDB'), path.join(destDir, 'IndexedDB'));

console.log('Copying Local Storage...');
copyDirRecursive(path.join(srcDir, 'Local Storage'), path.join(destDir, 'Local Storage'));

console.log('Profile files copied successfully to:', destDir);
