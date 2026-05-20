const fs = require('fs');
const path = require('path');

const targetPath = path.join(__dirname, 'src/environments/environment.ts');
const targetPathDev = path.join(__dirname, 'src/environments/environment.development.ts');

// Load environment variables
const apiUrl = process.env.API_URL || 'http://localhost:8080';

const envConfigFile = `export const environment = {
  production: true,
  apiUrl: '${apiUrl}'
};
`;

const envConfigFileDev = `export const environment = {
  production: false,
  apiUrl: 'http://localhost:8080'
};
`;

// Ensure directories exist
const dir = path.dirname(targetPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

// Write the files
fs.writeFileSync(targetPath, envConfigFile, 'utf8');
fs.writeFileSync(targetPathDev, envConfigFileDev, 'utf8');

console.log(`Angular environments generated successfully! API_URL set to: ${apiUrl}`);
