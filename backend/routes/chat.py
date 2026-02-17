from fastapi import APIRouter
from pymongo import MongoClient
import google.generativeai as genai
import os
from dotenv import load_dotenv
from pydantic import BaseModel
from fastapi.responses import StreamingResponse
import asyncio

class ChatRequest(BaseModel):
    question: str

load_dotenv()

router = APIRouter()

# Mongo
client = MongoClient(os.getenv("MONGO_URI"))
db = client["company_bot"]
collection = db["docs"]

# Gemini
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))
model = genai.GenerativeModel("gemini-2.5-flash-lite")


@router.post("/chat")
def chat_with_company_bot(req: ChatRequest):
    question = req.question
    # 1️⃣ convert question → embedding
    emb = genai.embed_content(
        model="gemini-embedding-001",
        content=question
    )

    query_vector = emb["embedding"]

    # 2️⃣ vector search in Mongo
    results = collection.aggregate([
        {
            "$vectorSearch": {
                "index": "vector_index",
                "path": "embedding",
                "queryVector": query_vector,
                "numCandidates": 50,
                "limit": 3
            }
        }
    ])

    context_texts = []
    for r in results:
        context_texts.append(r["text"])

    context = "\n".join(context_texts)

    # 3️⃣ send to Gemini
    prompt = f"""
      You are a company HR assistant.
        Answer only using the company policy context below.
        Don't just copy paste from embedding be clear and present answer in your own way

        Context:
        {context}

        Question:
        {question}
    """

    async def generate_stream():
        response = model.generate_content(prompt, stream=True)
        for chunk in response:
            yield chunk.text
            await asyncio.sleep(0.2)

    return StreamingResponse(generate_stream(), media_type="text/plain")
