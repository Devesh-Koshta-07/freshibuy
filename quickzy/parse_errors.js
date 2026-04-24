const fs = require('fs');
const data = JSON.parse(fs.readFileSync('eslint_errors.json', 'utf8').replace(/^\uFEFF/, ''));
const errors = data.filter(d => d.errorCount > 0);
for (const file of errors) {
  console.log(file.filePath);
  for (const msg of file.messages) {
    if (msg.severity === 2) {
      console.log(`  Line ${msg.line}: ${msg.message} (${msg.ruleId})`);
    }
  }
}
