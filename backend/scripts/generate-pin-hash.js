#!/usr/bin/env node

/**
 * Utility script to generate SHA-256 hash for admin PINs
 * Usage: node scripts/generate-pin-hash.js <pin>
 * Example: node scripts/generate-pin-hash.js 1234
 */

const crypto = require('crypto');
const readline = require('readline');

function hashPin(pin) {
  return crypto.createHash('sha256').update(pin).digest('hex');
}

// Get PIN from command line argument or prompt
const pin = process.argv[2];

if (pin) {
  // PIN provided as argument
  const hash = hashPin(pin);
  console.log(`\nPIN: ${pin}`);
  console.log(`SHA-256 Hash: ${hash}\n`);
  console.log(`Add this to your .env file:`);
  console.log(`ADMIN_PIN_HASHES=${hash}\n`);
  console.log(`Or for multiple PINs (comma-separated):`);
  console.log(`ADMIN_PIN_HASHES=${hash},<another-hash>\n`);
} else {
  // Interactive mode
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  rl.question('Enter the PIN to hash: ', (pin) => {
    if (!pin || pin.trim().length < 4) {
      console.error('Error: PIN must be at least 4 characters');
      rl.close();
      process.exit(1);
    }

    const hash = hashPin(pin.trim());
    console.log(`\nPIN: ${pin.trim()}`);
    console.log(`SHA-256 Hash: ${hash}\n`);
    console.log(`Add this to your .env file:`);
    console.log(`ADMIN_PIN_HASHES=${hash}\n`);
    console.log(`Or for multiple PINs (comma-separated):`);
    console.log(`ADMIN_PIN_HASHES=${hash},<another-hash>\n`);
    
    rl.close();
  });
}

