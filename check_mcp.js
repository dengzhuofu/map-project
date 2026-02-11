const { spawn } = require('child_process');

const env = {
  ...process.env,
  PLATFORM: "MODELSCOPE",
  TOKEN: "pk.eyJqdGkiOjM5NTUwLCJpYXQiOjE3NzA2MDIyMDl9.i852CYCrUdhCWle-dqZNoniOSMsH1hffyDGAnnjn2AQ"
};

const child = spawn('npx', ['-y', 'atlas-tools-mcp-server@latest'], {
  env,
  stdio: ['pipe', 'pipe', 'pipe'],
  shell: true
});

let buffer = '';

child.stdout.on('data', (data) => {
  const str = data.toString();
  buffer += str;
  const lines = buffer.split('\n');
  buffer = lines.pop();

  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      if (!line.trim().startsWith('{')) {
          console.log('STDOUT:', line);
          continue;
      }
      const msg = JSON.parse(line);
      if (msg.id === 1) {
        // Initialized, list tools
        console.log('Initialized. Listing tools...');
        child.stdin.write(JSON.stringify({
          jsonrpc: "2.0", id: 2, method: "tools/list", params: {}
        }) + "\n");
      } else if (msg.id === 2) {
        console.log('Tools:', msg.result.tools.map(t => t.name));
        
        // Try AdcodeToGeojson with children=false
        console.log('Calling AdcodeToGeojson for 330100 (children=false)...');
        child.stdin.write(JSON.stringify({
          jsonrpc: "2.0", id: 3, method: "tools/call", 
          params: { name: "AdcodeToGeojson", arguments: { adcode: "330100", children: false } }
        }) + "\n");
      } else if (msg.id === 3) {
        // Output result summary (it might be large)
        if (msg.result && msg.result.content && msg.result.content[0] && msg.result.content[0].text) {
             const text = msg.result.content[0].text;
             console.log('GeoJSON Length:', text.length);
             console.log('GeoJSON Start:', text.substring(0, 100));
        } else {
             console.log('Result:', JSON.stringify(msg.result, null, 2));
        }
        process.exit(0);
      }
    } catch (e) {
        // console.error(e);
    }
  }
});

child.stderr.on('data', (d) => {
    // console.error('ERR:', d.toString())
});

child.stdin.write(JSON.stringify({
  jsonrpc: "2.0", id: 1, method: "initialize",
  params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "test", version: "1.0" } }
}) + "\n");

setTimeout(() => {
    console.log('Timeout');
    process.exit(1);
}, 30000);
