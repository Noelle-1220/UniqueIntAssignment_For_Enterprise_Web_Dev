// SparseMatrix keeps huge matrices small by storing only the non-zero values, as one sorted list per row.
// It loads matrices from text files, reads and changes single cells, and adds, subtracts and multiplies two matrices.
// A menu lets the user choose the operation, and the result goes to a results file; run it with: node SparseMatrix.js
// No outside code is reused, and the file rules come from the assignment PDF (DSA HW02 - SparseMatrix).
const fs = require('fs');

const INPUT_DIR = __dirname + '/../../sample_inputs';
const RESULT_DIR = __dirname + '/../../sample_results';
const WRONG_FORMAT = 'Input file has wrong format';

// JavaScript has no std::invalid_argument, so this class plays that role.
// It is thrown for badly formatted files and for operations the matrix sizes do not allow.
class InvalidArgumentError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InvalidArgumentError';
  }
}

// Moves past spaces and tabs and returns the position of the next real character.
// The assignment says whitespace on a line must be ignored, and this is where that happens.
function skipBlanks(text, i, end) {
  while (i < end && (text[i] === ' ' || text[i] === '\t')) i++;
  return i;
}

// Finds the first position in a sorted list whose value is not smaller than the target.
// It halves the search range each time, so a row of any length is searched quickly.
function lowerBound(list, target) {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;            // the middle position, rounded down
    if (list[mid] < target) low = mid + 1;
    else high = mid;
  }
  return low;
}

// Reads a header line such as "rows=4795" and returns the number after the equals sign.
// Throws the wrong-format error when the word, the equals sign or the digits are not as expected.
function readHeaderValue(text, start, end, word) {
  let i = skipBlanks(text, start, end);
  for (let k = 0; k < word.length; k++) {
    if (i >= end || text[i] !== word[k]) throw new InvalidArgumentError(WRONG_FORMAT);
    i++;
  }
  i = skipBlanks(text, i, end);
  if (i >= end || text[i] !== '=') throw new InvalidArgumentError(WRONG_FORMAT);
  i = skipBlanks(text, i + 1, end);

  const digitsStart = i;
  let value = 0;
  while (i < end && text[i] >= '0' && text[i] <= '9') {
    value = value * 10 + (text.charCodeAt(i) - 48);   // the character '0' has code 48
    i++;
  }
  if (i === digitsStart) throw new InvalidArgumentError(WRONG_FORMAT);   // no digits, so no size
  if (skipBlanks(text, i, end) !== end) throw new InvalidArgumentError(WRONG_FORMAT);   // decimals or extra text
  return value;
}

// Reads one entry such as "(0, 381, -694)" and stores its three numbers in the entry object.
// Returns false for anything else: other brackets, decimals, missing commas or extra text.
function readEntry(text, start, end, entry) {
  let i = skipBlanks(text, start, end);
  if (i >= end || text[i] !== '(') return false;
  i++;

  for (let part = 0; part < 3; part++) {
    i = skipBlanks(text, i, end);
    let negative = false;
    if (i < end && text[i] === '-') { negative = true; i++; }

    const digitsStart = i;
    let value = 0;
    while (i < end && text[i] >= '0' && text[i] <= '9') {
      value = value * 10 + (text.charCodeAt(i) - 48);
      i++;
    }
    if (i === digitsStart) return false;        // a number must have at least one digit
    if (negative) value = 0 - value;

    // The first two numbers are followed by a comma, and the last one by a closing bracket.
    i = skipBlanks(text, i, end);
    const expected = part < 2 ? ',' : ')';
    if (i >= end || text[i] !== expected) return false;
    i++;

    if (part === 0) entry.row = value;
    else if (part === 1) entry.col = value;
    else entry.value = value;
  }
  return skipBlanks(text, i, end) === end;      // nothing else may follow the closing bracket
}

// This class stores a sparse matrix as one sorted column list and one value list for every row.
// Empty rows hold null, so rows with no data cost almost no memory.
class SparseMatrix {

  // Builds a matrix from a file path (text) or as an empty matrix from a row and column count (numbers).
  // These are the two constructors the assignment asks for.
  constructor(first, second) {
    if (typeof first === 'string') {
      this.loadFromFile(first);
    } else {
      this.initialize(first, second);
    }
  }

  // Sets the size and prepares an empty list for every row.
  // Throws when the sizes are not whole numbers of zero or more.
  initialize(numRows, numCols) {
    const valid = (n) => typeof n === 'number' && n >= 0 && n % 1 === 0;
    if (!valid(numRows) || !valid(numCols)) {
      throw new InvalidArgumentError('Rows and columns must be whole numbers of zero or more');
    }
    this.rows = numRows;
    this.cols = numCols;
    this.skippedEntries = 0;                    // entries ignored because they fall outside the matrix
    this.rowCols = [];                          // rowCols[r] lists the columns that hold a value in row r
    this.rowVals = [];                          // rowVals[r] lists those values in the same order
    for (let r = 0; r < numRows; r++) {
      this.rowCols[r] = null;
      this.rowVals[r] = null;
    }
  }

  // Reads the matrix file line by line and fills the matrix through setElement.
  // Blank lines are skipped, a repeated position keeps its last value, and out-of-range entries are skipped.
  loadFromFile(matrixFilePath) {
    const text = fs.readFileSync(matrixFilePath, 'utf8');
    const entry = { row: 0, col: 0, value: 0 };
    let headerLines = 0;                        // how many of the two header lines are read
    let numRows = 0;
    let lineStart = 0;

    // Cut the text into lines at every '\n' or '\r', so Windows files work as well.
    for (let i = 0; i <= text.length; i++) {
      if (i === text.length || text[i] === '\n' || text[i] === '\r') {
        if (skipBlanks(text, lineStart, i) !== i) {          // only look at lines that hold something
          if (headerLines === 0) {
            numRows = readHeaderValue(text, lineStart, i, 'rows');
            headerLines = 1;
          } else if (headerLines === 1) {
            this.initialize(numRows, readHeaderValue(text, lineStart, i, 'cols'));
            headerLines = 2;
          } else {
            if (!readEntry(text, lineStart, i, entry)) throw new InvalidArgumentError(WRONG_FORMAT);
            if (entry.row < 0 || entry.row >= this.rows || entry.col < 0 || entry.col >= this.cols) {
              this.skippedEntries++;                         // outside the declared size, so ignore it
            } else {
              this.setElement(entry.row, entry.col, entry.value);
            }
          }
        }
        lineStart = i + 1;
      }
    }
    if (headerLines < 2) throw new InvalidArgumentError(WRONG_FORMAT);   // the rows or cols line is missing
  }

  // Stops any read or write that points outside the matrix.
  checkIndex(currRow, currCol) {
    if (currRow < 0 || currRow >= this.rows || currCol < 0 || currCol >= this.cols) {
      throw new InvalidArgumentError('Position (' + currRow + ', ' + currCol + ') is outside the matrix');
    }
  }

  // Returns the value at a position, or 0 when nothing is stored there.
  // It searches only the one row, using binary search.
  getElement(currRow, currCol) {
    this.checkIndex(currRow, currCol);
    const cols = this.rowCols[currRow];
    if (cols === null) return 0;
    const pos = lowerBound(cols, currCol);
    if (pos < cols.length && cols[pos] === currCol) return this.rowVals[currRow][pos];
    return 0;
  }

  // Stores a value at a position, replacing any value already there.
  // Setting 0 removes the entry, so zeros are never kept.
  setElement(currRow, currCol, value) {
    this.checkIndex(currRow, currCol);
    const cols = this.rowCols[currRow];

    // The first value in an empty row starts that row's lists.
    if (cols === null) {
      if (value === 0) return;
      this.rowCols[currRow] = [currCol];
      this.rowVals[currRow] = [value];
      return;
    }

    const vals = this.rowVals[currRow];
    const pos = lowerBound(cols, currCol);
    const found = pos < cols.length && cols[pos] === currCol;

    if (found) {
      if (value !== 0) { vals[pos] = value; return; }        // replace the old value
      // Remove the entry by moving everything after it one place to the left.
      for (let k = pos; k < cols.length - 1; k++) {
        cols[k] = cols[k + 1];
        vals[k] = vals[k + 1];
      }
      cols.length = cols.length - 1;
      vals.length = vals.length - 1;
      if (cols.length === 0) { this.rowCols[currRow] = null; this.rowVals[currRow] = null; }
      return;
    }

    if (value === 0) return;                    // nothing stored and nothing to store
    // Make room for one more entry, move the larger columns to the right, then place the new one.
    const n = cols.length;
    cols[n] = 0;
    vals[n] = 0;
    for (let k = n; k > pos; k--) {
      cols[k] = cols[k - 1];
      vals[k] = vals[k - 1];
    }
    cols[pos] = currCol;
    vals[pos] = value;
  }

  // Counts how many non-zero values the matrix holds.
  countStored() {
    let total = 0;
    for (let r = 0; r < this.rows; r++) {
      if (this.rowCols[r] !== null) total += this.rowCols[r].length;
    }
    return total;
  }

  // Adds this matrix and another one of the same size.
  // Throws when the sizes differ.
  add(other) {
    if (this.rows !== other.rows || this.cols !== other.cols) {
      throw new InvalidArgumentError('Addition needs two matrices of the same size (' +
        this.rows + 'x' + this.cols + ' and ' + other.rows + 'x' + other.cols + ')');
    }
    return this.combine(other, 1);
  }

  // Subtracts another matrix of the same size from this one.
  // Throws when the sizes differ.
  subtract(other) {
    if (this.rows !== other.rows || this.cols !== other.cols) {
      throw new InvalidArgumentError('Subtraction needs two matrices of the same size (' +
        this.rows + 'x' + this.cols + ' and ' + other.rows + 'x' + other.cols + ')');
    }
    return this.combine(other, -1);
  }

  // Merges the matching rows of two matrices, adding the second one times sign (1 or -1).
  // Both rows are sorted, so one pass through each is enough, and zero results are dropped.
  combine(other, sign) {
    const result = new SparseMatrix(this.rows, this.cols);
    for (let r = 0; r < this.rows; r++) {
      const ac = this.rowCols[r];
      const bc = other.rowCols[r];
      if (ac === null && bc === null) continue;
      const av = this.rowVals[r];
      const bv = other.rowVals[r];
      const na = ac === null ? 0 : ac.length;
      const nb = bc === null ? 0 : bc.length;
      const rc = [];
      const rv = [];
      let n = 0;
      let i = 0;
      let j = 0;

      while (i < na || j < nb) {
        let col;
        let value;
        if (j >= nb || (i < na && ac[i] < bc[j])) {          // only this matrix has the column
          col = ac[i]; value = av[i]; i++;
        } else if (i >= na || bc[j] < ac[i]) {               // only the other matrix has it
          col = bc[j]; value = sign * bv[j]; j++;
        } else {                                             // both have it, so combine the values
          col = ac[i]; value = av[i] + sign * bv[j]; i++; j++;
        }
        if (value !== 0) { rc[n] = col; rv[n] = value; n++; }
      }
      if (n > 0) { result.rowCols[r] = rc; result.rowVals[r] = rv; }
    }
    return result;
  }

  // Multiplies this matrix by another one.
  // Throws when this matrix's columns do not equal the other matrix's rows.
  multiply(other) {
    if (this.cols !== other.rows) {
      throw new InvalidArgumentError('Multiplication needs the first matrix columns to equal the second matrix rows (' +
        this.cols + ' and ' + other.rows + ')');
    }
    const result = new SparseMatrix(this.rows, other.cols);

    // One working row of totals is reused for every row of the answer.
    const totals = [];
    for (let j = 0; j < other.cols; j++) totals[j] = 0;

    for (let r = 0; r < this.rows; r++) {
      const ac = this.rowCols[r];
      if (ac === null) continue;
      const av = this.rowVals[r];
      let low = other.cols;                     // the smallest and largest columns touched in this row
      let high = -1;

      // Each value a at column k scales row k of the other matrix and adds it into the totals.
      for (let p = 0; p < ac.length; p++) {
        const bc = other.rowCols[ac[p]];
        if (bc === null) continue;
        const bv = other.rowVals[ac[p]];
        const a = av[p];
        for (let q = 0; q < bc.length; q++) totals[bc[q]] += a * bv[q];
        if (bc[0] < low) low = bc[0];
        if (bc[bc.length - 1] > high) high = bc[bc.length - 1];
      }
      if (high < 0) continue;                   // no row of the other matrix matched

      // Collect the non-zero totals in column order, and clear them for the next row.
      const rc = [];
      const rv = [];
      let n = 0;
      for (let j = low; j <= high; j++) {
        if (totals[j] !== 0) { rc[n] = j; rv[n] = totals[j]; n++; totals[j] = 0; }
      }
      if (n > 0) { result.rowCols[r] = rc; result.rowVals[r] = rv; }
    }
    return result;
  }

  // Writes the matrix to a file in the same format the input files use.
  // The text is written in large pieces so a big result never has to fit in one string.
  saveToFile(outputFilePath) {
    let slash = -1;
    for (let i = 0; i < outputFilePath.length; i++) {
      if (outputFilePath[i] === '/' || outputFilePath[i] === '\\') slash = i;
    }
    if (slash > 0) fs.mkdirSync(outputFilePath.substring(0, slash), { recursive: true });

    const fd = fs.openSync(outputFilePath, 'w');
    let piece = 'rows=' + this.rows + '\ncols=' + this.cols + '\n';
    for (let r = 0; r < this.rows; r++) {
      const cols = this.rowCols[r];
      if (cols === null) continue;
      const vals = this.rowVals[r];
      for (let k = 0; k < cols.length; k++) {
        piece += '(' + r + ', ' + cols[k] + ', ' + vals[k] + ')\n';
      }
      if (piece.length > 1000000) { fs.writeSync(fd, piece); piece = ''; }   // write out about 1 MB at a time
    }
    fs.writeSync(fd, piece);
    fs.closeSync(fd);
  }
}

// Returns the file name found after the last slash or backslash of a path.
function baseName(filePath) {
  let cut = -1;
  for (let i = 0; i < filePath.length; i++) {
    if (filePath[i] === '/' || filePath[i] === '\\') cut = i;
  }
  return filePath.substring(cut + 1);
}

// Removes spaces and surrounding quotes, which Windows adds when a path is copied.
function cleanPath(text) {
  let start = 0;
  let end = text.length;
  while (start < end && (text[start] === ' ' || text[start] === '"')) start++;
  while (end > start && (text[end - 1] === ' ' || text[end - 1] === '"')) end--;
  return text.substring(start, end);
}

// Loads one matrix and reports how long it took and how much memory it used.
// A name that exists inside sample_inputs is used from there, otherwise it is treated as a full path.
function loadMatrix(name) {
  let path = INPUT_DIR + '/' + name;
  if (!fs.existsSync(path)) path = name;
  if (!fs.existsSync(path)) throw new InvalidArgumentError('File not found: ' + name);

  const memBefore = process.memoryUsage().heapUsed;
  const t0 = process.hrtime.bigint();
  const matrix = new SparseMatrix(path);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const bytes = process.memoryUsage().heapUsed - memBefore;

  console.log('Loaded ' + baseName(name) + ': ' + matrix.rows + ' x ' + matrix.cols + ', ' +
    matrix.countStored() + ' stored values  |  time: ' + ms.toFixed(3) + ' ms  |  memory: ' + bytes + ' bytes');
  if (matrix.skippedEntries > 0) {
    console.log('  Note: ' + matrix.skippedEntries + ' entries were outside the matrix size and were skipped.');
  }
  return matrix;
}

// Loads the two matrices, runs the chosen operation, and saves the answer.
// It reports the time and memory of the operation, then writes the result file.
function runOperation(operation, nameA, nameB) {
  const a = loadMatrix(nameA);
  const b = loadMatrix(nameB);

  const memBefore = process.memoryUsage().heapUsed;
  const t0 = process.hrtime.bigint();
  let result;
  if (operation === 'add') result = a.add(b);
  else if (operation === 'subtract') result = a.subtract(b);
  else result = a.multiply(b);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const bytes = process.memoryUsage().heapUsed - memBefore;
  console.log('Did ' + operation + ': ' + result.rows + ' x ' + result.cols + ', ' +
    result.countStored() + ' stored values  |  time: ' + ms.toFixed(3) + ' ms  |  memory: ' + bytes + ' bytes');

  const outputPath = RESULT_DIR + '/' + operation + '_' + baseName(nameA) + '_' + baseName(nameB) + '_results.txt';
  result.saveToFile(outputPath);
  console.log('Saved the result to: ' + outputPath);
}

// Shows the menu and asks for the operation and the two file names.
// The assignment asks that the user can choose the operation, and readline is used only for that.
async function askUser() {
  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (question) => new Promise((resolve) => rl.question(question, resolve));

  console.log('Choose an operation:');
  console.log('  1) Add');
  console.log('  2) Subtract');
  console.log('  3) Multiply');
  const choice = cleanPath(await ask('Enter 1, 2 or 3: '));
  let operation = null;
  if (choice === '1') operation = 'add';
  else if (choice === '2') operation = 'subtract';
  else if (choice === '3') operation = 'multiply';
  if (operation === null) { rl.close(); throw new InvalidArgumentError('Please enter 1, 2 or 3'); }

  const nameA = cleanPath(await ask('First matrix file (a name inside sample_inputs, or a full path): '));
  const nameB = cleanPath(await ask('Second matrix file (a name inside sample_inputs, or a full path): '));
  rl.close();
  return { operation, nameA, nameB };
}

// The main program accepts either a typed menu or command-line words: node SparseMatrix.js add fileA fileB
// Any error is printed in one clear line and the program stops with a failure code.
async function main() {
  try {
    let choice;
    if (process.argv.length >= 5) {
      const word = process.argv[2];
      const operation = (word === '1' || word === 'add') ? 'add'
        : (word === '2' || word === 'subtract') ? 'subtract'
        : (word === '3' || word === 'multiply') ? 'multiply' : null;
      if (operation === null) throw new InvalidArgumentError('Operation must be add, subtract or multiply');
      choice = { operation: operation, nameA: process.argv[3], nameB: process.argv[4] };
    } else {
      choice = await askUser();
    }
    runOperation(choice.operation, choice.nameA, choice.nameB);
  } catch (err) {
    console.log('Error: ' + err.message);
    process.exitCode = 1;
  }
}

module.exports = { SparseMatrix, InvalidArgumentError };
if (require.main === module) main();
