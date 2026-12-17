import fs from 'node:fs';
import path from 'node:path';

function walkDir(dir, callback) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      walkDir(fullPath, callback);
    } else if (stat.isFile() && (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts') || fullPath.endsWith('.css'))) {
      callback(fullPath);
    }
  }
}

walkDir('/app/applet/src', (filePath) => {
  let content = fs.readFileSync(filePath, 'utf8');
  let updated = content;

  // Replace emerald (#18B982) with gold (#D4AF37)
  updated = updated.replace(/#18B982/g, '#D4AF37');
  updated = updated.replace(/#1fd195/g, '#E5C158'); // lighter gold hover

  // Replace cyan (#22D3EE) with light ivory (#F5F1E6) or gold (#D4AF37)
  updated = updated.replace(/#22D3EE/g, '#F5F1E6');
  updated = updated.replace(/#38bdf8/g, '#FFFDF9');

  // Replace dark blue background tones with pure black #171717 / #1F1F1F
  updated = updated.replace(/#090D12/g, '#171717');
  updated = updated.replace(/#06090D/g, '#171717');
  updated = updated.replace(/#0B1117/g, '#1F1F1F');
  updated = updated.replace(/#111820/g, '#1F1F1F');

  if (updated !== content) {
    fs.writeFileSync(filePath, updated, 'utf8');
    console.log(`Rethemed: ${filePath}`);
  }
});

console.log('Retheming complete.');
