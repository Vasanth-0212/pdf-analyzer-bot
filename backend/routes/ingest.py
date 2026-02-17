from fastapi import APIRouter, UploadFile, File, HTTPException
from pymongo import MongoClient
import google.generativeai as genai
import os
from dotenv import load_dotenv
from pypdf import PdfReader
import io

load_dotenv()

router = APIRouter()

# Mongo
client = MongoClient(os.getenv("MONGO_URI"))
db = client["company_bot"]
collection = db["docs"]

# Gemini
genai.configure(api_key=os.getenv("GEMINI_API_KEY"))


# 🔹 chunking
def chunk_text(text, chunk_size=50):
    words = text.split()
    chunks = []
    for i in range(0, len(words), chunk_size):
        chunks.append(" ".join(words[i:i + chunk_size]))
    return chunks


# 🔹 extract text from pdf
def extract_pdf_text(file_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(file_bytes))
    text = ""

    for page in reader.pages:
        page_text = page.extract_text()
        if page_text:
            text += page_text + "\n"

    return text


# 🔹 ingest endpoint
@router.post("/ingest")
async def ingest_company_policy(file: UploadFile = File(...)):
    print("File received:", file.filename)
    try:
        # read pdf
        contents = await file.read()

        if file.content_type != "application/pdf":
            raise HTTPException(status_code=400, detail="Upload a PDF file")

        # extract text
        text = extract_pdf_text(contents)
        print(text)

        if not text.strip():
            raise HTTPException(status_code=400, detail="No text found in PDF")

        # delete old embeddings
        collection.delete_many({})

        # chunk
        chunks = chunk_text(text)

        docs = []

        for chunk in chunks:
            emb = genai.embed_content(
                model="gemini-embedding-001",
                content=chunk
            )

            docs.append({
                "text": chunk,
                "embedding": emb["embedding"]
            })

        if docs:
            collection.insert_many(docs)

        return {
            "status": "company policy ingested",
            "chunks": len(docs),
            "filename": file.filename
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
