

interface WebSocketEntry {
    socket: WebSocket,
    callback: Function,
    isConnect: boolean,
    heartbeatTime: number,
    reConnectNum?: number,
    url: string
};

class WebSocketService {
    private webSockets: Record<string, WebSocketEntry> = {}
    private heartbeatTimers: Record<string, number> = {}


}


export default new WebSocketService();