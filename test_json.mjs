// Test script to verify Vite JSON plugin behavior
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, 'src', 'assets', 'geo', 'china.json');
const json = fs.readFileSync(filePath, 'utf8');

console.log('File size:', json.length, 'chars');
console.log('First 100 chars:', JSON.stringify(json.slice(0, 100)));

// Test 1: Basic JSON.parse
try {
  const parsed = JSON.parse(json);
  console.log('Test 1 - JSON.parse: OK');
  console.log('  Type:', parsed.type);
  console.log('  Features:', parsed.features.length);
} catch(e) {
  console.log('Test 1 - JSON.parse: FAILED');
  console.log('  Error:', e.message);
}

// Test 2: Strip BOM and parse (like Vite does)
function stripBomTag(content) {
  if (content.charCodeAt(0) === 0xfeff) {
    return content.slice(1);
  }
  return content;
}

const stripped = stripBomTag(json);
console.log('\nTest 2 - After stripBomTag:');
console.log('  Size:', stripped.length, 'chars');
console.log('  BOM detected:', json.charCodeAt(0) === 0xfeff);

try {
  const parsed = JSON.parse(stripped);
  console.log('  JSON.parse: OK');
} catch(e) {
  console.log('  JSON.parse: FAILED');
  console.log('  Error:', e.message);
}

// Test 3: Check for unusual Unicode characters
console.log('\nTest 3 - Unicode analysis:');
let issues = [];
for (let i = 0; i < json.length; i++) {
  const code = json.charCodeAt(i);
  if (code >= 0x80 && code <= 0x9F) {
    issues.push({pos: i, code: code.toString(16), char: json[i]});
  }
  if (code === 0xFEFF) {
    issues.push({pos: i, code: code.toString(16), char: json[i], type: 'BOM'});
  }
  // Check for unescaped control chars that might cause issues
  if (code < 0x20 && code !== 0x09 && code !== 0x0A && code !== 0x0D) {
    issues.push({pos: i, code: code.toString(16), char: json[i], type: 'control'});
  }
}
console.log('  Issues found:', issues.length);
if (issues.length > 0) {
  console.log('  First 10:');
  issues.slice(0, 10).forEach(i => {
    console.log('    pos:', i.pos, 'code:', i.code, 'char:', JSON.stringify(i.char), 'type:', i.type || 'C1');
  });
}

// Test 4: Try stringify and re-parse (like Vite build mode)
console.log('\nTest 4 - JSON.stringify roundtrip:');
try {
  const parsed = JSON.parse(json);
  const stringified = JSON.stringify(parsed);
  console.log('  Stringified size:', stringified.length, 'chars');
  const reparsed = JSON.parse(stringified);
  console.log('  Re-parsed: OK');
  console.log('  Features:', reparsed.features.length);
} catch(e) {
  console.log('  FAILED:', e.message);
}

// Test 5: Check if the file has valid JSON structure manually
console.log('\nTest 5 - Structure check:');
const firstChar = json.trim().charAt(0);
const lastChar = json.trim().charAt(json.trim().length - 1);
console.log('  First char:', firstChar, '(should be {)');
console.log('  Last char:', lastChar, '(should be })');
console.log('  Starts with {:', firstChar === '{');
console.log('  Ends with }:', lastChar === '}');