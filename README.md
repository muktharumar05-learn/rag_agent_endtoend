# RAG Agent with Source Retrieval

A simple RAG (Retrieval-Augmented Generation) agent that returns sources with chunk numbers, built with LangGraph and FastAPI. Supports OpenAI, Groq, and open-source GPT-OSS models.

## Features

- ✅ **Document Upload**: Upload PDF and TXT files
- ✅ **RAG with Sources**: Get answers with exact chunk numbers used
- ✅ **Document Management**: List, view, and delete documents via web UI
- ✅ **Modern Web Interface**: Clean, responsive UI with Tailwind CSS
- ✅ **RESTful API**: Full API for programmatic access
- ✅ **Multiple Model Support**: OpenAI, Groq, and open-source GPT-OSS models
- ✅ **Configuration-Based**: Easy model switching via config.yaml
- ✅ **Chat History**: Support for follow-up questions and conversation context

## Quick Start

1. **Install dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

2. **Set up environment**:
   ```bash
   cp env.example .env
   # Edit .env and add your Groq API key (default provider)
   export GROQ_API_KEY="your_groq_api_key_here"
   ```

3. **Configure the model** (config.yaml is required):
   ```bash
   # The config.yaml file is already configured for Groq
   # Edit config.yaml to change model providers if needed
   ```

4. **Start the server**:
   ```bash
   python web_server.py
   ```

5. **Open the web interface**:
   ```
   http://localhost:8000/static/index.html
   ```

## Model Configuration

The RAG agent supports multiple model providers through `config.yaml`:

### Groq Models (Default - Fast Inference)
```yaml
model:
  provider: "groq"
  groq:
    model_name: "openai/gpt-oss-20b"  # or "llama-3.3-70b-versatile"
    api_key_env: "GROQ_API_KEY"
    temperature: 0.7
    max_tokens: 1000

embeddings:
  provider: "groq"
  groq:
    model_name: "text-embedding-ada-002"
    api_key_env: "GROQ_API_KEY"
```

### OpenAI Models
```yaml
model:
  provider: "openai"
  openai:
    model_name: "gpt-4o-mini"
    temperature: 0.7
    max_tokens: 1000

embeddings:
  provider: "openai"
  openai:
    model_name: "text-embedding-ada-002"
    api_key_env: "OPENAI_API_KEY"
```

### GPT-OSS Models (Open Source)
```yaml
model:
  provider: "gpt_oss"
  gpt_oss:
    model_name: "gpt-oss-20b"  # or "gpt-oss-120b"
    api_url: "http://localhost:8801/v1"
    temperature: 0.7
    max_tokens: 1000
    extra_params:
      reasoning_effort: "high"

embeddings:
  provider: "gpt_oss"  # Also supports GPT-OSS embeddings
  gpt_oss:
    model_name: "gpt-oss-20b"
    api_url: "http://localhost:8801/v1"
```

See [setup_gpt_oss.md](setup_gpt_oss.md) for detailed setup instructions for all providers.

## Project Structure

```
rag-agent/
├── rag_agent.py          # Core RAG agent with LangGraph
├── web_server.py         # FastAPI web server
├── config.yaml           # Model and system configuration
├── static/
│   └── index.html        # Web UI
├── requirements.txt      # Python dependencies
├── env.example          # Environment variables template
├── setup_gpt_oss.md     # GPT-OSS setup guide
├── chroma_db/           # Vector database (auto-created)
└── README.md            # This file
```

## API Endpoints

- `POST /upload` - Upload documents
- `POST /chat` - Chat with RAG agent
- `GET /documents` - List all documents
- `DELETE /documents/{id}` - Delete document by ID
- `DELETE /documents/by-filename/{filename}` - Delete by filename
- `GET /health` - Health check

## Usage

1. **Upload documents** using the web interface
2. **Ask questions** in the chat interface
3. **View sources** with chunk numbers in responses
4. **Manage documents** using the Document Library section

## Response Schema

```json
{
  "response": "Answer to your question",
  "sources": [
    {
      "filename": "document.txt",
      "content": "Chunk content...",
      "chunk_number": 1,
      "total_chunks": 5,
      "metadata": {...}
    }
  ]
}
```

## Requirements

- Python 3.10+
- OpenAI API key
- See `requirements.txt` for full dependency list
