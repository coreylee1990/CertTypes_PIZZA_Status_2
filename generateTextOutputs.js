#!/usr/bin/env node

/**
 * Generate text file outputs for operator certification analysis
 * Run this script to create index.txt and individual operator profile files
 * 
 * Usage: node generateTextOutputs.js
 */

import { generateTextOutputs } from './src/utils/textOutputGenerator.js';

console.log('Generating text outputs...\n');

try {
  generateTextOutputs();
  console.log('\n✓ Text output generation completed successfully!');
  console.log('  - output/index.txt');
  console.log('  - output/operator_profiles/*.txt');
} catch (error) {
  console.error('✗ Error generating text outputs:', error);
  process.exit(1);
}
