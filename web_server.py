"""
Web server for the minimal chat agent
"""

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from typing import List, Optional
import uvicorn
import os
from dotenv import load_dotenv
from rag_agent import RAGAgent, WorkerAgent
import traceback

# Load environment variables from .env file
load_dotenv()

app = FastAPI(title="RAG Agent with Sources", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize the RAG agent
try:
    # rag_agent = RAGAgent()
    rag_agent = WorkerAgent(config_path="config.yaml")
    agent_available = True
except Exception as e:
    print(f"Warning: Could not initialize RAG agent: {e}")
    agent_available = False
    traceback.print_exc()

# Pydantic models
class ChatMessage(BaseModel):
    message: str
    session_id: Optional[str] = None
    document_ids: Optional[List[str]] = None

class ChatResponse(BaseModel):
    response: str
    sources: List[dict]

class DocumentUploadResponse(BaseModel):
    message: str
    chunks_created: int

# API Routes
@app.get("/")
async def root():
    return {"message": "RAG Agent with Sources API", "status": "running"}

@app.post("/chat", response_model=ChatResponse)
async def chat(message: ChatMessage):
    """Chat with the RAG agent"""
    if not agent_available:
        raise HTTPException(status_code=500, detail="RAG agent not available")
    
    try:
        response, sources = rag_agent.chat(
            message=message.message,
            session_id=message.session_id,
            document_ids=message.document_ids
        )
        
        # Format sources for response
        formatted_sources = []
        for source in sources:
            formatted_sources.append({
                "filename": source.metadata.get("filename", "Unknown"),
                "content": source.page_content,
                "chunk_number": source.metadata.get("chunk_number", "Unknown"),
                "total_chunks": source.metadata.get("total_chunks", "Unknown"),
                "metadata": source.metadata
            })
        
        return ChatResponse(response=response, sources=formatted_sources)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/upload", response_model=DocumentUploadResponse)
async def upload_document(file: UploadFile = File(...)):
    """Upload and process a document"""
    if not agent_available:
        raise HTTPException(status_code=500, detail="RAG agent not available")
    
    try:
        # Save uploaded file temporarily
        file_path = f"temp_{file.filename}"
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)
        
        # Process document with RAG agent
        result = rag_agent.add_document(file_path, file.filename)
        
        # Clean up temp file
        os.remove(file_path)
        
        return DocumentUploadResponse(
            message=result,
            chunks_created=1  # We'll extract this from the result message
        )
    except Exception as e:
        print(f"❌ Upload error: {str(e)}")  # Log to console
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/documents")
async def list_documents():
    """List all uploaded documents"""
    if not agent_available:
        return {"documents": []}
    
    try:
        documents = rag_agent.list_documents()
        return {"documents": documents}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/documents/{document_id}")
async def delete_document(document_id: str):
    """Delete a document by its document ID"""
    if not agent_available:
        raise HTTPException(status_code=500, detail="RAG agent not available")
    
    try:
        success = rag_agent.delete_document(document_id)
        if success:
            return {"message": f"Document {document_id} deleted successfully"}
        else:
            raise HTTPException(status_code=404, detail=f"Document {document_id} not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/documents/by-filename/{filename}")
async def delete_document_by_filename(filename: str):
    """Delete a document by its filename"""
    if not agent_available:
        raise HTTPException(status_code=500, detail="RAG agent not available")
    
    try:
        success = rag_agent.delete_document_by_filename(filename)
        if success:
            return {"message": f"Document {filename} deleted successfully"}
        else:
            raise HTTPException(status_code=404, detail=f"Document {filename} not found")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "agent_available": agent_available
    }

# Serve static files
app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/app", response_class=HTMLResponse)
async def serve_frontend():
    """Serve the chat interface"""
    with open("static/index.html", "r") as f:
        return HTMLResponse(content=f.read())

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
