import asyncio
import json
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import init_db
from app.core.hardware import get_hardware_stats
from app.api.routes import router as api_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    broadcast_task = asyncio.create_task(broadcast_hardware_stats_periodic())
    yield
    broadcast_task.cancel()
    try:
        await broadcast_task
    except asyncio.CancelledError:
        pass


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        async with self._lock:
            self.active_connections.append(websocket)

    async def disconnect(self, websocket: WebSocket):
        async with self._lock:
            if websocket in self.active_connections:
                self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        payload = json.dumps(message, default=str)
        async with self._lock:
            connections = list(self.active_connections)
        disconnected = []
        for connection in connections:
            try:
                await connection.send_text(payload)
            except WebSocketDisconnect:
                disconnected.append(connection)
            except Exception as e:
                logger.warning(f"Broadcast send error: {e}")
                disconnected.append(connection)
        if disconnected:
            async with self._lock:
                for conn in disconnected:
                    if conn in self.active_connections:
                        self.active_connections.remove(conn)


manager = ConnectionManager()


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                if msg.get("type") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong"}))
                elif msg.get("type") == "request_hardware_stats":
                    hardware_stats = await get_hardware_stats()
                    await websocket.send_text(json.dumps({
                        "type": "hardware_stats",
                        "data": hardware_stats,
                    }))
            except json.JSONDecodeError:
                await websocket.send_text(json.dumps({"type": "error", "message": "Invalid JSON"}))
    except WebSocketDisconnect:
        await manager.disconnect(websocket)


async def broadcast_task_progress(task_id: int, video_name: str, progress: float, status: str):
    await manager.broadcast({
        "type": "task_progress",
        "task_id": task_id,
        "video_name": video_name,
        "progress": progress,
        "status": status,
    })


async def broadcast_hardware_stats_periodic():
    """Broadcast hardware stats to all connected clients. Slows down when idle."""
    while True:
        try:
            if len(manager.active_connections) > 0:
                stats = await get_hardware_stats()
                await manager.broadcast({
                    "type": "hardware_stats",
                    "data": stats,
                })
                await asyncio.sleep(5)
            else:
                await asyncio.sleep(30)  # Slow poll when idle
        except Exception:
            await asyncio.sleep(10)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
