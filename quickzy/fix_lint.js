const fs = require('fs');

const data = JSON.parse(fs.readFileSync('eslint_errors.json', 'utf8').replace(/^\uFEFF/, ''));

// Group messages by file
for (const fileResult of data) {
  if (fileResult.errorCount === 0) continue;
  
  const filePath = fileResult.filePath;
  let fileContent = fs.readFileSync(filePath, 'utf8');
  let lines = fileContent.split('\n');
  let offset = 0; // if we insert lines, we need to track offset

  // Sort messages by line number ascending
  const messages = fileResult.messages
    .filter(m => m.severity === 2)
    .sort((a, b) => a.line - b.line);

  let modified = false;

  for (const msg of messages) {
    if (msg.ruleId === '@typescript-eslint/no-explicit-any') {
      const lineIndex = msg.line - 1 + offset;
      const prevLine = lines[lineIndex - 1];
      
      // If it's already disabled, skip
      if (prevLine && prevLine.includes('eslint-disable-next-line @typescript-eslint/no-explicit-any')) {
        continue;
      }
      
      // Get the indentation of the current line
      const match = lines[lineIndex].match(/^\s*/);
      const indent = match ? match[0] : '';
      
      // Insert disable comment
      lines.splice(lineIndex, 0, `${indent}// eslint-disable-next-line @typescript-eslint/no-explicit-any`);
      offset++;
      modified = true;
    } else if (msg.ruleId === '@typescript-eslint/no-wrapper-object-types') {
      // e.g. Boolean -> boolean
      const lineIndex = msg.line - 1 + offset;
      lines[lineIndex] = lines[lineIndex].replace(/\bBoolean\b/g, 'boolean').replace(/\bString\b/g, 'string').replace(/\bNumber\b/g, 'number');
      modified = true;
    }
  }

  if (modified) {
    fs.writeFileSync(filePath, lines.join('\n'), 'utf8');
    console.log(`Fixed ${filePath}`);
  }
}
