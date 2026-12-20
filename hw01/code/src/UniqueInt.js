// UniqueInt reads integers from a text file and writes the unique ones, sorted, to a results file.
// Values only range from -1023 to 1023, so one true/false flag per value is enough.
// A flag turns true when its number appears, which removes duplicates and keeps the order.
// Run it from the src folder with: node UniqueInt.js
const fs = require('fs');

const MIN_VALUE = -1023;          // the smallest integer we accept
const MAX_VALUE = 1023;           // the largest integer we accept
const OFFSET = 1023;              // moves -1023..1023 onto the positions 0..2046
const TABLE_SIZE = 2047;          // the number of values we can tell apart

// This class holds the two functions the assignment asks for.
// Neither function uses a built-in sort, set or list helper.
class UniqueInt {

  // Checks one line and returns its integer, or null when the line must be skipped.
  // Blank lines, two numbers, letters, decimals and out-of-range values are skipped.
  static readNextItemFromFile(text, start, end) {
    let i = start;

    // Step past any spaces or tabs at the front of the line.
    while (i < end && (text[i] === ' ' || text[i] === '\t')) i++;
    if (i === end) return null;                 // nothing but blanks, so skip the line

    // Notice a minus sign, and let a plus sign pass without changing the value.
    let negative = false;
    if (text[i] === '-') { negative = true; i++; }
    else if (text[i] === '+') { i++; }

    // Collect the digits and build the number as we go.
    // Each new digit shifts the value left by one place: value * 10 + digit.
    const digitsStart = i;
    let value = 0;
    while (i < end && text[i] >= '0' && text[i] <= '9') {
      value = value * 10 + (text.charCodeAt(i) - 48);   // the character '0' has code 48
      if (value > 99999) value = 99999;                 // cap the value so huge numbers cannot overflow
      i++;
    }
    if (i === digitsStart) return null;         // no digits found, as in "-", "as" or "!as"

    // Step past any spaces or tabs at the end of the line.
    while (i < end && (text[i] === ' ' || text[i] === '\t')) i++;
    if (i !== end) return null;                 // something else follows, as in "5 -598", "4.67" or "a0"

    if (negative) value = -value;
    if (value < MIN_VALUE || value > MAX_VALUE) return null;   // the number falls outside the allowed range
    return value;
  }

  // Reads the input file and records every valid integer it finds.
  // Writes the unique integers, in increasing order, to the output file.
  static processFile(inputFilePath, outputFilePath) {
    const text = fs.readFileSync(inputFilePath, 'utf8');

    // Prepare the flags. seen[k] becomes true once the integer (k - 1023) shows up.
    const seen = [];
    for (let k = 0; k < TABLE_SIZE; k++) seen[k] = false;

    // Cut the text into lines at every '\n' or '\r',
    // so files saved on Windows (CRLF) work as well.
    let lineStart = 0;
    for (let i = 0; i <= text.length; i++) {
      if (i === text.length || text[i] === '\n' || text[i] === '\r') {
        const num = UniqueInt.readNextItemFromFile(text, lineStart, i);
        if (num !== null) seen[num + OFFSET] = true;   // flag this number as seen
        lineStart = i + 1;
      }
    }

    // Read the flags from the first to the last.
    // The numbers come out already sorted, and each appears only once.
    let output = '';
    for (let k = 0; k < TABLE_SIZE; k++) {
      if (seen[k]) output += (k - OFFSET) + '\n';
    }

    // Create the results folder if it is missing, then save the output.
    const folder = outputFilePath.substring(0, outputFilePath.lastIndexOf('/'));
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(outputFilePath, output);
  }
}

// The main program runs each input file through processFile.
// It prints the run time and memory used for every file, as the assignment requires.
const inputDir = __dirname + '/../../sample_inputs';
const resultDir = __dirname + '/../../sample_results';

// Returns the file name found after the last slash or backslash of a path.
function baseName(filePath) {
  let cut = -1;
  for (let i = 0; i < filePath.length; i++) {
    if (filePath[i] === '/' || filePath[i] === '\\') cut = i;
  }
  return filePath.substring(cut + 1);
}

// Collect any file names or paths typed after the command (for example: node UniqueInt.js sample_02.txt).
// A plain loop does the copying, so no built-in array method is needed.
let files = [];
for (let i = 2; i < process.argv.length; i++) files[files.length] = process.argv[i];

// When no names were typed, process every file in the sample_inputs folder.
// If that folder is missing, explain what to do instead of crashing.
if (files.length === 0) {
  if (!fs.existsSync(inputDir)) {
    console.log('The sample_inputs folder was not found at: ' + inputDir);
    console.log('Create it and add the input files, or run: node UniqueInt.js path/to/input.txt');
    process.exit(1);
  }
  files = fs.readdirSync(inputDir);
}

for (const name of files) {
  // Use the file inside sample_inputs when it exists there, otherwise treat the name as a direct path.
  let inputPath = inputDir + '/' + name;
  if (!fs.existsSync(inputPath)) inputPath = name;
  if (!fs.existsSync(inputPath)) {
    console.log(name + '  |  file not found, skipped');
    continue;
  }

  // Note the memory in use and the clock before the work begins.
  const memBefore = process.memoryUsage().heapUsed;
  const t0 = process.hrtime.bigint();

  UniqueInt.processFile(inputPath, resultDir + '/' + baseName(name) + '_results.txt');

  // Measure the time and memory the work used, then print them.
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const bytes = process.memoryUsage().heapUsed - memBefore;
  console.log(baseName(name) + '  |  time: ' + ms.toFixed(3) + ' ms  |  memory: ' + bytes + ' bytes');
}
