from fastapi import FastAPI
from pymongo import MongoClient
from dotenv import load_dotenv
import os
from routes.ingest import router as ingest_router
from routes.chat import router as chat_router
from fastapi.responses import StreamingResponse
import asyncio
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mongo
mongo_uri = os.getenv("MONGO_URI")
client = MongoClient(mongo_uri)
db = client["company_bot"]
collection = db["docs"]

app.include_router(ingest_router)
app.include_router(chat_router)

@app.get("/")
def root():
    return {"status": "backend running"}

@app.get("/test-db")
def test_db():
    doc = collection.find_one()

    if not doc:
        return {"message": "no documents found"}

    return {
        "text": doc["text"],
        "embedding_length": len(doc["embedding"])
    }


async def stream():
    for i in range(5):
        yield f"chunk {i}\n"
        await asyncio.sleep(1)

@app.get("/stream")
async def streaming():
    return StreamingResponse(stream(), media_type="text/plain")


