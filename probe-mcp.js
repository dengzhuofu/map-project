const { spawn } = require('child_process');

const env = {
  ...process.env,
  PLATFORM: "MODELSCOPE",
  TOKEN: "pk.eyJqdGkiOjM5NTUwLCJpYXQiOjE3NzA2MDIyMDl9.i852CYCrUdhCWle-dqZNoniOSMsH1hffyDGAnnjn2AQ"
};

const child = spawn('npx', ['-y', 'atlas-tools-mcp-server@latest'], {
  env,
  stdio: ['pipe', 'pipe', 'inherit'],
  shell: true
});

let buffer = '';

child.stdout.on('data', (data) => {
  const str = data.toString();
  console.log('RECEIVED:', str);
  buffer += str;
  
  const lines = buffer.split('\n');
  buffer = lines.pop(); // Keep incomplete line

  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id === 1) {
        // Initialized, send tools/list
        const listReq = JSON.stringify({
          jsonrpc: "2.0",
          id: 2,
          method: "tools/list",
          params: {}
        }) + "\n";
        child.stdin.write(listReq);
      } else if (msg.id === 2) {
        // Tools list received
        console.log('TOOLS:', JSON.stringify(msg.result, null, 2));
        process.exit(0);
      }
    } catch (e) {
      // ignore partial json
    }
  }
});

const initMsg = JSON.stringify({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "probe", version: "1.0" }
  }
}) + "\n";

child.stdin.write(initMsg);

setTimeout(() => {
  console.log('Timeout');
  process.exit(1);
}, 30000);
