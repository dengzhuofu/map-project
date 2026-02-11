import { spawn, ChildProcess } from 'child_process'

export class McpService {
  private child: ChildProcess | null = null
  private requestMap: Map<number, { resolve: (val: any) => void; reject: (err: any) => void }> =
    new Map()
  private msgId = 0
  private initialized = false
  private buffer = ''

  private stderrBuffer = ''

  constructor() {}

  private startServer() {
    if (this.child) return

    const env = {
      ...process.env,
      PLATFORM: 'MODELSCOPE',
      TOKEN:
        'pk.eyJqdGkiOjM5NTUwLCJpYXQiOjE3NzA2MDIyMDl9.i852CYCrUdhCWle-dqZNoniOSMsH1hffyDGAnnjn2AQ'
    }

    // Use shell: true for npx on Windows
    this.child = spawn('npx', ['-y', 'atlas-tools-mcp-server@latest'], {
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: true
    })

    this.child.stdout?.on('data', (data) => {
      const str = data.toString()
      this.buffer += str
      this.processBuffer()
    })

    this.child.stderr?.on('data', (data) => {
      const str = data.toString()
      console.error('MCP STDERR:', str)
      this.stderrBuffer += str
    })

    this.child.on('error', (err) => {
      console.error('MCP Server Error:', err)
      this.child = null
      this.initialized = false
    })

    this.child.on('exit', (code) => {
      console.log('MCP Server Exited:', code)
      this.child = null
      this.initialized = false
    })
  }

  private processBuffer() {
    const lines = this.buffer.split('\n')
    // Check if the last line is complete (ends with newline). 
    // If not, it's a partial line, put it back in buffer.
    // Actually split('\n') puts the remainder in the last element.
    this.buffer = lines.pop() || '' 

    for (const line of lines) {
      if (!line.trim()) continue
      try {
        const msg = JSON.parse(line)
        this.handleMessage(msg)
      } catch (e) {
        // Only log if it looks like JSON but failed, or ignore if it's just npm logs
        if (line.trim().startsWith('{')) {
           console.error('Failed to parse MCP message:', line, e)
        } else {
           console.log('MCP STDOUT (Non-JSON):', line)
        }
      }
    }
  }

  private handleMessage(msg: any) {
    if (msg.id !== undefined) {
      const req = this.requestMap.get(msg.id)
      if (req) {
        if (msg.error) {
          req.reject(msg.error)
        } else {
          req.resolve(msg.result)
        }
        this.requestMap.delete(msg.id)
      }
    } else {
      // Notification or request from server (not handled for now)
      console.log('MCP Notification:', msg)
    }
  }

  private send(method: string, params: any): Promise<any> {
    if (!this.child) {
      this.startServer()
    }

    return new Promise((resolve, reject) => {
      const id = ++this.msgId
      this.requestMap.set(id, { resolve, reject })
      const req = JSON.stringify({ jsonrpc: '2.0', id, method, params })
      
      if (!this.child || !this.child.stdin) {
          this.requestMap.delete(id)
          reject(new Error('MCP server not started'))
          return
      }

      this.child.stdin.write(req + '\n', (err) => {
        if (err) {
            this.requestMap.delete(id)
            reject(err)
        }
      })

      // Timeout for request
      setTimeout(() => {
          if (this.requestMap.has(id)) {
              this.requestMap.delete(id)
              reject(new Error(`MCP Request Timeout: ${method}`))
          }
      }, 60000) // 60s timeout
    })
  }

  public async initialize() {
    if (this.initialized) return
    if (!this.child) this.startServer()
    
    try {
        await this.send('initialize', {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'electron-app', version: '1.0' }
        })
        
        const notification = JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })
        this.child?.stdin?.write(notification + '\n')
        
        this.initialized = true
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      console.error('MCP Initialize failed', e)
      if (this.stderrBuffer) {
        throw new Error(`MCP Init Failed: ${msg}. Log: ${this.stderrBuffer.slice(-200)}`)
      }
      throw new Error(msg)
    }
  }

  public async createMap(params: any) {
    await this.initialize()
    
    // Check if CreateMap tool exists (optional, skipping for speed)
    
    const result = await this.send('tools/call', {
      name: 'CreateMap',
      arguments: params
    })
    
    return result
  }

  public async callTool(name: string, args: any) {
    await this.initialize()
    return await this.send('tools/call', {
      name,
      arguments: args
    })
  }
}
