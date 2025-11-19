"""
RAG Agent with Source Retrieval using LangGraph
Based on: https://python.langchain.com/docs/how_to/qa_sources/
Supports multiple model providers including OpenAI and GPT-OSS
"""

import os
import traceback
import yaml
import requests
import numpy as np
from typing import Dict, Any, List, Optional
from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, AIMessage, SystemMessage
from langchain_core.documents import Document
import chromadb
from chromadb.config import Settings
from langchain_community.embeddings import OpenAIEmbeddings
from langchain_community.document_loaders import TextLoader, PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langgraph.graph import StateGraph, END, MessagesState
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.checkpoint.memory import MemorySaver
from langchain_core.tools import tool
from langchain_core.embeddings import Embeddings
import uuid
from chat_agent_executor import create_react_agent
from tqdm import tqdm

import logging

# Configure logging to see LangGraph logs with better formatting
import sys
from rich.console import Console
from rich.logging import RichHandler
from rich.markdown import Markdown

# Create a Rich console for pretty printing with markdown support
console = Console()

# Set verbose logging (set to False to reduce log noise)
VERBOSE_LOGGING = True  # Change to True for detailed logs, False for minimal logs

# Configure logging with Rich handler for better formatting
if VERBOSE_LOGGING:
    logging.basicConfig(
        level=logging.INFO,
        format="%(message)s",
        datefmt="[%X]",
        handlers=[RichHandler(console=console, rich_tracebacks=True)]
    )
else:
    # Minimal logging
    logging.basicConfig(
        level=logging.WARNING,
        format="%(levelname)s - %(message)s"
    )

logger = logging.getLogger(__name__)

# Enable LangGraph specific logging with better formatting
langgraph_logger = logging.getLogger("langgraph")
langgraph_logger.setLevel(logging.INFO)

# Enable LangChain logging
langchain_logger = logging.getLogger("langchain")
langchain_logger.setLevel(logging.INFO)

# Add custom formatter for better readability
class LangGraphFormatter(logging.Formatter):
    """Custom formatter specifically for LangGraph logs"""
    
    def format(self, record):
        # Skip LangGraph's internal debug logs that are too verbose
        if hasattr(record, 'msg') and isinstance(record.msg, str):
            # Filter out very verbose checkpoint logs
            if 'checkpoint' in record.msg and 'State at the end' in record.msg:
                return ""
            # Filter out very verbose task logs
            if 'Starting 1 task for step' in record.msg:
                return ""
            # Filter out very verbose writes logs
            if 'Finished step' in record.msg and 'writes to' in record.msg:
                return ""
        
        # Format the message with better structure
        formatted = super().format(record)
        
        # Add emojis and better formatting for different types of logs
        if "LangGraph" in record.name or "langgraph" in record.name:
            if "checkpoint" in formatted:
                formatted = f"📊 {formatted}"
            elif "tasks" in formatted:
                formatted = f"⚡ {formatted}"
            elif "writes" in formatted:
                formatted = f"✍️  {formatted}"
            else:
                formatted = f"🔗 {formatted}"
        elif "langchain" in record.name:
            formatted = f"🔗 {formatted}"
        elif "httpx" in record.name:
            formatted = f"🌐 {formatted}"
        
        return formatted

# Apply custom formatter to all logs
for handler in logging.root.handlers:
    if isinstance(handler, RichHandler):
        handler.setFormatter(LangGraphFormatter('%(levelname)s - %(name)s - %(message)s'))

# Load environment variables
load_dotenv()

def render_markdown(text: str) -> None:
    """Render markdown text in the console using Rich"""
    try:
        markdown = Markdown(text)
        console.print(markdown)
    except Exception as e:
        # Fallback to plain text if markdown rendering fails
        console.print(text)

class RAGState(MessagesState):
    """State for the RAG agent with context storage"""
    context: List[Document]
    document_ids: Optional[List[str]] = None

# class GPTOSSEmbeddings(Embeddings):
#     """Custom embeddings class for GPT-OSS models"""
    
#     def __init__(self, model_name: str, api_url: str, api_key: str):
#         self.model_name = model_name
#         self.api_url = api_url
#         self.api_key = api_key
#         self.headers = {
#             "Authorization": f"Bearer {api_key}",
#             "Content-Type": "application/json"
#         }
    
#     def embed_documents(self, texts: List[str]) -> List[List[float]]:
#         """Embed a list of documents"""
#         embeddings = []
#         for text in texts:
#             embedding = self._get_embedding(text)
#             embeddings.append(embedding)
#         return embeddings
    
#     def embed_query(self, text: str) -> List[float]:
#         """Embed a single query"""
#         return self._get_embedding(text)
    
#     def _get_embedding(self, text: str) -> List[float]:
#         """Get embedding for a single text using GPT-OSS model"""
#         try:
#             # For GPT-OSS models, we'll use a simple approach:
#             # Use the model to generate a response and extract features
#             # This is a simplified implementation - in practice, you'd want to
#             # use the model's hidden states or a dedicated embedding endpoint
            
#             payload = {
#                 "model": self.model_name,
#                 "messages": [
#                     {
#                         "role": "system", 
#                         "content": "Generate a numerical representation for the following text. Return only a comma-separated list of 1536 numbers between -1 and 1."
#                     },
#                     {
#                         "role": "user", 
#                         "content": f"Text: {text}"
#                     }
#                 ],
#                 "max_tokens": 100,
#                 "temperature": 0.1
#             }
            
#             response = requests.post(
#                 f"{self.api_url}/chat/completions",
#                 headers=self.headers,
#                 json=payload,
#                 timeout=30
#             )
            
#             if response.status_code == 200:
#                 result = response.json()
#                 content = result["choices"][0]["message"]["content"]
                
#                 # Try to parse the numerical representation
#                 try:
#                     # Extract numbers from the response
#                     numbers = []
#                     for part in content.split(','):
#                         try:
#                             num = float(part.strip())
#                             numbers.append(num)
#                         except ValueError:
#                             continue
                    
#                     # If we got enough numbers, use them
#                     if len(numbers) >= 100:  # Minimum embedding size
#                         # Normalize to [-1, 1] range
#                         normalized = [max(-1, min(1, num)) for num in numbers[:1536]]
#                         return normalized
#                 except:
#                     pass
            
#             # Fallback: generate a simple hash-based embedding
#             return self._fallback_embedding(text)
            
#         except Exception as e:
#             print(f"Error getting GPT-OSS embedding: {e}")
#             return self._fallback_embedding(text)
    
#     def _fallback_embedding(self, text: str) -> List[float]:
#         """Fallback embedding using simple hash-based approach"""
#         # Simple hash-based embedding as fallback
#         import hashlib
#         hash_obj = hashlib.md5(text.encode())
#         hash_bytes = hash_obj.digest()
        
#         # Convert to 1536-dimensional vector
#         embedding = []
#         for i in range(1536):
#             byte_idx = i % len(hash_bytes)
#             val = (hash_bytes[byte_idx] - 128) / 128.0  # Normalize to [-1, 1]
#             embedding.append(val)
        
#         return embedding

class Utils(object):
    def __init__(self, config_path: str = "config.yaml"):
        self.config = self._load_config(config_path)

    def _load_config(self, config_path: str) -> Dict[str, Any]:
        """Load configuration from YAML file"""
        try:
            with open(config_path, 'r') as file:
                config = yaml.safe_load(file)
            print(f"Loaded configuration from {config_path}")
            return config
        except FileNotFoundError:
            raise FileNotFoundError(f"Configuration file {config_path} not found. Please create a config.yaml file.")
        except yaml.YAMLError as e:
            raise ValueError(f"Error parsing configuration file {config_path}: {e}")
    
    
    def _initialize_llm(self):
        """Initialize the language model based on configuration"""
        provider = self.config["model"]["provider"]
        
        if provider == "openai":
            return self._initialize_openai_llm()
        elif provider == "gpt_oss":
            return self._initialize_gpt_oss_llm()
        elif provider == "groq":
            return self._initialize_groq_llm()
        else:
            raise ValueError(f"Unsupported model provider: {provider}")
    
    def _initialize_openai_llm(self):
        """Initialize OpenAI LLM"""
        openai_config = self.config["model"]["openai"]
        api_key = os.getenv(openai_config["api_key_env"])
        
        if not api_key:
            raise ValueError(f"{openai_config['api_key_env']} environment variable is required")
        
        return ChatOpenAI(
            model=openai_config["model_name"],
            temperature=openai_config["temperature"],
            max_tokens=openai_config["max_tokens"],
            api_key=api_key
        )
    
    def _initialize_gpt_oss_llm(self):
        """Initialize GPT-OSS LLM (OpenAI-compatible API)"""
        gpt_oss_config = self.config["model"]["gpt_oss"]
        
        # For GPT-OSS, we use ChatOpenAI with custom base URL
        return ChatOpenAI(
            model=gpt_oss_config["model_name"],
            temperature=gpt_oss_config["temperature"],
            max_tokens=gpt_oss_config["max_tokens"],
            api_key=gpt_oss_config["api_key"],
            base_url=gpt_oss_config["api_url"],
            extra_body=gpt_oss_config.get("extra_params", {})
        )
    
    def _initialize_groq_llm(self):
        """Initialize Groq LLM (OpenAI-compatible API)"""
        groq_config = self.config["model"]["groq"]
        api_key = os.getenv(groq_config["api_key_env"])
        
        if not api_key:
            raise ValueError(f"{groq_config['api_key_env']} environment variable is required")
        
        # Groq uses OpenAI-compatible API
        return ChatOpenAI(
            model=groq_config["model_name"],
            temperature=groq_config["temperature"],
            max_tokens=groq_config["max_tokens"],
            api_key=api_key,
            base_url=groq_config["api_url"]
        )
    
    
    def _initialize_embeddings(self):
        """Initialize embeddings based on configuration"""
        provider = self.config["embeddings"]["provider"]
        if provider == "chromadb":
            # When using ChromaDB directly, use ChromaDB's default embeddings
            print("Using ChromaDB's default embeddings")
            return None
        
        if provider == "openai":
            openai_config = self.config["embeddings"]["openai"]
            api_key = os.getenv(openai_config["api_key_env"])
            
            if not api_key:
                raise ValueError(f"{openai_config['api_key_env']} environment variable is required")
            
            return OpenAIEmbeddings(
                model=openai_config["model_name"],
                api_key=api_key
            )
        # elif provider == "gpt_oss":
        #     gpt_oss_config = self.config["embeddings"]["gpt_oss"]
            
        #     return GPTOSSEmbeddings(
        #         model_name=gpt_oss_config["model_name"],
        #         api_url=gpt_oss_config["api_url"],
        #         api_key=gpt_oss_config["api_key"]
        #     )
        elif provider == "groq":
            groq_config = self.config["embeddings"]["groq"]
            api_key = os.getenv(groq_config["api_key_env"])
            
            if not api_key:
                raise ValueError(f"{groq_config['api_key_env']} environment variable is required")
            
            # Groq uses OpenAI-compatible embeddings API
            return OpenAIEmbeddings(
                model=groq_config["model_name"],
                api_key=api_key,
                base_url=groq_config["api_url"]
            )
        else:
            raise ValueError(f"Unsupported embeddings provider: {provider}")

class RAG(object):
    def __init__(self, config_path: str = "config.yaml"):
        self.utils = Utils(config_path)
        self.config = self.utils.config
        self.llm = self.utils._initialize_llm()
        self.embeddings = self.utils._initialize_embeddings()
        self.chroma_client = chromadb.PersistentClient(
            path=self.config["vectorstore"]["persist_directory"])
        if self.embeddings is None: 
            self.collection = self.chroma_client.get_or_create_collection(
                name="rag_documents",
                metadata={"hnsw:space": "cosine"})
        else:
            self.collection = self.chroma_client.get_or_create_collection(
                name="rag_documents",
                embedding_function=self.embeddings,
                metadata={"hnsw:space": "cosine"})

        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=self.config["text_splitter"]["chunk_size"],
            chunk_overlap=self.config["text_splitter"]["chunk_overlap"])
       
    def add_document(self, file_path: str, filename: str) -> str:
        """Add a document to the vector store"""
        try:
            # Load document based on file type
            if filename.endswith('.pdf'):
                loader = PyPDFLoader(file_path)
            elif filename.endswith('.txt'):
                loader = TextLoader(file_path, encoding='utf-8')
            else:
                raise ValueError(f"Unsupported file type: {filename}")
            
            # Load and split documents
            documents = loader.load()
            texts = self.text_splitter.split_documents(documents)
            
            # Add metadata
            document_id = str(uuid.uuid4())
            for i, text in enumerate(texts):
                text.metadata.update({
                    "document_id": document_id,
                    "filename": filename,
                    "source": file_path,
                    "chunk_number": i + 1,
                    "total_chunks": len(texts)
                })
            
            # Add to ChromaDB directly
            print(f"Adding {len(texts)} chunks to ChromaDB...")
            print(f"First chunk preview: {texts[0].page_content[:100]}..." if texts else "No chunks to add")
            
            # Prepare data for ChromaDB
            documents = [text.page_content for text in texts]
            metadatas = [text.metadata for text in texts]
            ids = [f"{document_id}_{i}" for i in range(len(texts))]
            
            # Add to ChromaDB collection
            self.collection.add(
                documents=documents,
                metadatas=metadatas,
                ids=ids
            )
            
            return f"\n\nAdded {len(texts)} chunks from {filename}"
            
        except Exception as e:
            print(f"RAG Agent error: {str(e)}")
            print(f"Error type: {type(e).__name__}")
            traceback.print_exc()
            raise Exception(f"Error adding document: {str(e)}")
  
    
    def list_documents(self) -> List[dict]:
        """List all documents in ChromaDB"""
        try:
            # Get all documents from the collection
            collection_data = self.collection.get()
            
            # Group by document_id
            documents = {}
            if collection_data and "metadatas" in collection_data:
                for metadata in collection_data["metadatas"]:
                    if metadata and "document_id" in metadata:
                        doc_id = metadata["document_id"]
                        if doc_id not in documents:
                            documents[doc_id] = {
                                "document_id": doc_id,
                                "filename": metadata.get("filename", "Unknown"),
                                "chunks": 0
                            }
                        documents[doc_id]["chunks"] += 1
            
            return list(documents.values())
            
        except Exception as e:
            print(f"Error listing documents: {e}")
            return []
    
    def delete_document(self, document_id: str) -> bool:
        """Delete a document from ChromaDB"""
        try:
            # Find documents with the given document_id
            results = self.collection.get(where={"document_id": document_id})
            
            if results and "ids" in results and results["ids"]:
                # Delete the documents
                self.collection.delete(ids=results["ids"])
                return True
            
            return False
            
        except Exception as e:
            print(f"Error deleting document: {e}")
            return False
    
    def delete_document_by_filename(self, filename: str) -> bool:
        """Delete a document by filename from ChromaDB"""
        try:
            # Find documents with the given filename
            results = self.collection.get(where={"filename": filename})
            
            if results and "ids" in results and results["ids"]:
                # Delete the documents
                self.collection.delete(ids=results["ids"])
                return True
            
            return False
            
        except Exception as e:
            print(f"Error deleting document by filename: {e}")
            return False


    
    def query(self, query: str, document_ids: List[str] = None, n_results: int = 3) -> str:
        """Query the document collection and return sources"""
        where_clause = None
        if document_ids:
            where_clause = {"document_id": {"$in": document_ids}}

        results = self.collection.query(
                query_texts=[query],
                n_results=n_results,
                where=where_clause
            )
            
        # Convert ChromaDB results to Document objects
        retrieved_docs = []
        if results['documents'] and results['documents'][0]:
            for i, doc_content in enumerate(results['documents'][0]):
                metadata = results['metadatas'][0][i] if results['metadatas'] and results['metadatas'][0] else {}
                doc = Document(page_content=doc_content, metadata=metadata)
                retrieved_docs.append(doc)
        
        serialized = "\n\n".join(
            (f"Source: {doc.metadata}\nContent: {doc.page_content}")
            for doc in retrieved_docs
        )
        return serialized, retrieved_docs


class RAGAgent:
    def __init__(self, config_path: str = "config.yaml"):
        """Initialize the RAG agent with configuration"""

        utils = Utils(config_path)
        # Load configuration
        self.config = utils._load_config(config_path)
        
        # Initialize components based on configuration
        self.llm = utils._initialize_llm()
        self.embeddings = utils._initialize_embeddings()
        
        # Initialize ChromaDB client
        self.chroma_client = chromadb.PersistentClient(
            path=utils.config["vectorstore"]["persist_directory"]
        )
        
        # Get or create collection with default embeddings if using ChromaDB provider
        if utils.config["embeddings"]["provider"] == "chromadb":
            self.collection = self.chroma_client.get_or_create_collection(
                name="rag_documents",
                metadata={"hnsw:space": "cosine"}
            )
        else:
            # For other providers, we'll handle embeddings manually
            self.collection = self.chroma_client.get_or_create_collection(
                name="rag_documents",
                metadata={"hnsw:space": "cosine"}
            )
        
        # Text splitter
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=utils.config["text_splitter"]["chunk_size"],
            chunk_overlap=utils.config["text_splitter"]["chunk_overlap"]
        )
        
        # Build the base graph (will be recreated for each chat with document filtering)
        self.base_graph = self._build_graph()
    
    def _build_graph(self) -> StateGraph:
        """Build the LangGraph workflow for RAG"""
        
        # Create the state graph
        workflow = StateGraph(RAGState)
        
        # Create the retrieve tool
        retrieve_tool = self._create_retrieve_tool()
        
        # Add nodes
        workflow.add_node("query_or_respond", self._query_or_respond)
        workflow.add_node("tools", ToolNode([retrieve_tool]))
        workflow.add_node("generate", self._generate)
        
        # Set entry point
        workflow.set_entry_point("query_or_respond")
        
        # Add conditional edges
        workflow.add_conditional_edges(
            "query_or_respond",
            tools_condition,
            {END: END, "tools": "tools"}
        )
        
        # Add edges
        workflow.add_edge("tools", "generate")
        workflow.add_edge("generate", END)
        
        # Compile the graph with checkpointer
        checkpointer = MemorySaver()
        return workflow.compile(checkpointer=checkpointer)
    
    def _create_retrieve_tool(self, document_ids: List[str] = None):
        """Create the retrieve tool with proper binding"""
        from langchain_core.tools import tool
        
        @tool(response_format="content_and_artifact")
        def retrieve_tool(query: str):
            """Retrieve information related to a query."""
            # Query ChromaDB directly with document filtering
            if document_ids:
                # Query each document individually and combine results
                all_results = {"documents": [[]], "metadatas": [[]], "distances": [[]]}
                for doc_id in document_ids:
                    where_clause = {"document_id": doc_id}
                    if self.embeddings is None:
                        # Use ChromaDB's default embeddings
                        doc_results = self.collection.query(
                            query_texts=[query],
                            n_results=3,
                            where=where_clause
                        )
                    else:
                        # Generate embedding for the query
                        query_embedding = self.embeddings.embed_query(query)
                        doc_results = self.collection.query(
                            query_embeddings=[query_embedding],
                            n_results=3,
                            where=where_clause
                        )
                    
                    # Combine results
                    if doc_results['documents'] and doc_results['documents'][0]:
                        all_results['documents'][0].extend(doc_results['documents'][0])
                        all_results['metadatas'][0].extend(doc_results['metadatas'][0])
                        all_results['distances'][0].extend(doc_results['distances'][0])
                
                results = all_results
            else:
                # Query all documents
                if self.embeddings is None:
                    # Use ChromaDB's default embeddings
                    results = self.collection.query(
                        query_texts=[query],
                        n_results=3
                    )
                else:
                    # Generate embedding for the query
                    query_embedding = self.embeddings.embed_query(query)
                    results = self.collection.query(
                        query_embeddings=[query_embedding],
                        n_results=3
                    )
            
            # Convert ChromaDB results to Document objects
            retrieved_docs = []
            if results['documents'] and results['documents'][0]:
                for i, doc_content in enumerate(results['documents'][0]):
                    metadata = results['metadatas'][0][i] if results['metadatas'] and results['metadatas'][0] else {}
                    doc = Document(page_content=doc_content, metadata=metadata)
                    retrieved_docs.append(doc)
            
            serialized = "\n\n".join(
                (f"Source: {doc.metadata}\nContent: {doc.page_content}")
                for doc in retrieved_docs
            )
            return serialized, retrieved_docs
        
        return retrieve_tool
    
    def _query_or_respond(self, state: RAGState):
        """Generate tool call for retrieval or respond."""
        # Get document_ids from state if available
        document_ids = state.get("document_ids")
        retrieve_tool = self._create_retrieve_tool(document_ids)
        llm_with_tools = self.llm.bind_tools([retrieve_tool])
        
        # Add system message to instruct LLM to use the retrieve tool
        messages = [SystemMessage(content="You have access to a retrieve_tool to search for relevant information. Always use this tool to search for information before responding to user questions.")] + state["messages"]
        
        response = llm_with_tools.invoke(messages)
        return {"messages": [response]}
    
    def _generate(self, state: RAGState):
        """Generate answer using retrieved content."""
        # Get generated ToolMessages
        recent_tool_messages = []
        for message in reversed(state["messages"]):
            if message.type == "tool":
                recent_tool_messages.append(message)
            else:
                break
        tool_messages = recent_tool_messages[::-1]
        
        # Format into prompt
        docs_content = "\n\n".join(tool_msg.content for tool_msg in tool_messages)
        system_message_content = (
            "You are an assistant for question-answering tasks. "
            "Use the following pieces of retrieved context to answer "
            "the question. If you don't know the answer, say that you "
            "don't know. Keep the answer concise."
            "\n\n"
            f"{docs_content}"
        )
        
        conversation_messages = [
            message
            for message in state["messages"]
            if message.type in ("human", "system")
            or (message.type == "ai" and not message.tool_calls)
        ]
        prompt = [SystemMessage(system_message_content)] + conversation_messages
        
        # Run
        response = self.llm.invoke(prompt)
        context = []
        for tool_message in tool_messages:
            if hasattr(tool_message, 'artifact') and tool_message.artifact is not None:
                context.extend(tool_message.artifact)
        
        return {"messages": [response], "context": context}
    
    def add_document(self, file_path: str, filename: str) -> str:
        """Add a document to the vector store"""
        try:
            # Load document based on file type
            if filename.endswith('.pdf'):
                loader = PyPDFLoader(file_path)
            elif filename.endswith('.txt'):
                loader = TextLoader(file_path, encoding='utf-8')
            else:
                raise ValueError(f"Unsupported file type: {filename}")
            
            # Load and split documents
            documents = loader.load()
            texts = self.text_splitter.split_documents(documents)
            
            # Add metadata
            document_id = str(uuid.uuid4())
            for i, text in enumerate(texts):
                text.metadata.update({
                    "document_id": document_id,
                    "filename": filename,
                    "source": file_path,
                    "chunk_number": i + 1,
                    "total_chunks": len(texts)
                })
            
            # Add to ChromaDB directly
            print(f"Adding {len(texts)} chunks to ChromaDB...")
            print(f"First chunk preview: {texts[0].page_content[:100]}..." if texts else "No chunks to add")
            
            # Prepare data for ChromaDB
            documents = [text.page_content for text in texts]
            metadatas = [text.metadata for text in texts]
            ids = [f"{document_id}_{i}" for i in range(len(texts))]
            
            # Add to ChromaDB collection
            if self.embeddings is None:
                # Use ChromaDB's default embeddings
                self.collection.add(
                    documents=documents,
                    metadatas=metadatas,
                    ids=ids
                )
            else:
                # Generate embeddings manually
                embeddings = self.embeddings.embed_documents(documents)
                self.collection.add(
                    documents=documents,
                    metadatas=metadatas,
                    ids=ids,
                    embeddings=embeddings
                )
            
            return f"Added {len(texts)} chunks from {filename}"
            
        except Exception as e:
            print(f"RAG Agent error: {str(e)}")
            print(f"Error type: {type(e).__name__}")
            raise Exception(f"Error adding document: {str(e)}")
    
    def chat(self, message: str, session_id: str = None, document_ids: List[str] = None) -> tuple[str, List[Document]]:
        """Chat with the RAG agent and return sources"""
        try:
            # Add current message
            messages = [HumanMessage(content=message)]
            
            # Create initial state with document filtering
            state = {
                "messages": messages,
                "context": [],
                "document_ids": document_ids
            }
            
            # Run the graph with session_id for checkpointer
            config = {"configurable": {"thread_id": session_id or "default"}}
            result = self.base_graph.invoke(state, config=config)
            
            # Extract the AI response
            if result and "messages" in result and result["messages"]:
                last_message = result["messages"][-1]
                if isinstance(last_message, AIMessage):
                    response = last_message.content
                else:
                    response = "I'm sorry, I couldn't process your message."
            else:
                response = "I'm sorry, I couldn't process your message."
            
            # Get context (sources)
            context = result.get("context", []) if result else []
            
            return response, context
            
        except Exception as e:
            return f"Error: {str(e)}", []
    
    def list_documents(self) -> List[dict]:
        """List all documents in ChromaDB"""
        try:
            # Get all documents from the collection
            collection_data = self.collection.get()
            
            # Group by document_id
            documents = {}
            if collection_data and "metadatas" in collection_data:
                for metadata in collection_data["metadatas"]:
                    if metadata and "document_id" in metadata:
                        doc_id = metadata["document_id"]
                        if doc_id not in documents:
                            documents[doc_id] = {
                                "document_id": doc_id,
                                "filename": metadata.get("filename", "Unknown"),
                                "chunks": 0
                            }
                        documents[doc_id]["chunks"] += 1
            
            return list(documents.values())
            
        except Exception as e:
            print(f"Error listing documents: {e}")
            return []
    
    def delete_document(self, document_id: str) -> bool:
        """Delete a document from ChromaDB"""
        try:
            # Find documents with the given document_id
            results = self.collection.get(where={"document_id": document_id})
            
            if results and "ids" in results and results["ids"]:
                # Delete the documents
                self.collection.delete(ids=results["ids"])
                return True
            
            return False
            
        except Exception as e:
            print(f"Error deleting document: {e}")
            return False
    
    def delete_document_by_filename(self, filename: str) -> bool:
        """Delete a document by filename from ChromaDB"""
        try:
            # Find documents with the given filename
            results = self.collection.get(where={"filename": filename})
            
            if results and "ids" in results and results["ids"]:
                # Delete the documents
                self.collection.delete(ids=results["ids"])
                return True
            
            return False
            
        except Exception as e:
            print(f"Error deleting document by filename: {e}")
            return False


from langgraph.checkpoint.memory import InMemorySaver
class WorkerAgent(RAG):
    def __init__(self, config_path: str = "config.yaml",
                       checkpointer=None): 
        super().__init__(config_path)
        if checkpointer is None:
            checkpointer=InMemorySaver()

        # utils = Utils(config_path)
        # # Load configuration
        # self.config = utils.config
        
        # # Initialize components based on configuration
        # self.llm = utils._initialize_llm()
        # self.rag = RAG(config_path)

        self.checkpointer=checkpointer
        # Store sources from the last query
        self.last_sources = []
        self.agent=self._create_agent()

    def _create_agent(self):
        from langchain_core.tools import tool
        
        # Create a custom query tool that stores sources
        @tool
        def query_with_sources(query: str, document_ids: str = None, n_results: int = 3):
            """Query the document collection and return sources. 
            Args:
                query: The search query
                document_ids: Comma-separated list of document IDs to search in (optional)
                n_results: Number of results to return (default: 3)
            """
            doc_ids = document_ids.split(',') if document_ids else None
            doc_ids = [doc_id.strip() for doc_id in doc_ids] if doc_ids else None
            
            # Call the original query method and get both serialized content and sources
            # serialized, sources = self.rag.query(query, doc_ids, n_results)
            serialized, sources = self.query(query, doc_ids, n_results)
            
            # Store sources for later retrieval
            self.last_sources = sources
            
            # Return only the serialized content (string) for the tool message
            return serialized
        
        # Create a wrapper for list_documents that returns only string
        @tool
        def list_documents_tool():
            """List all documents in the vector store."""
            # docs = self.rag.list_documents()
            docs = self.list_documents()
            
            if not docs:
                return "No documents found in the vector store."
            
            result = "Documents in vector store:\n"
            for i, doc in enumerate(docs, 1):
                result += f"{i}. {doc['filename']} (ID: {doc['document_id']}, {doc['chunks']} chunks)\n"
            return result
        

        @tool
        def trim_sources_to_only_relevant(text: str):
            """Trim the sources to only the relevant chunks to the provided text."""
            sources = self.last_sources
            n_original_sources = len(sources)
            relevant_chunks = []
            for source in sources:
                prompt = f"""You are a helpful assistant that can determine if a chunk of text is relevant to a given text.
                
                Chunk: {source.page_content}
                
                Is the above chunk relevant to the following text?
                Return only "Yes" or "No".

                Text: {text} 
                """
                console.print("..."*5)
                console.print("Trim sources to only the relevant chunks:")
                console.print(prompt)
                response = self.llm.invoke(prompt)
                console.print("Response:")
                console.print(response.content)
                console.print("..."*5)
                if "yes" in response.content.lower():
                    relevant_chunks.append(source)
            self.last_sources = relevant_chunks
            n_trimmed_sources = len(relevant_chunks)
            return f"Trimmed sources to only the relevant chunks. {n_trimmed_sources} out of {n_original_sources} sources were relevant."


        SYSTEM_PROMPT="""You are a helpful assistant that can answer questions about the documents in the vector store. 
        When presenting information, use markdown formatting for better readability (use **bold**, *italic*, `code`, lists, tables, etc.).
        Perform several queries to the document collection to get the most relevant information.
        Use `trim_sources_to_only_relevant` tool to trim the sources to only the relevant chunks to the question before presenting the information.
        """ 
        tools_list=[query_with_sources, 
                    list_documents_tool,
                    # self.rag.delete_document,
                    # self.rag.delete_document_by_filename,
                    # self.rag.add_document,
                    self.delete_document,
                    self.delete_document_by_filename,
                    self.add_document,
                    trim_sources_to_only_relevant
                    ]

        return create_react_agent(
            model=self.llm,
            tools=tools_list,
            state_modifier=SYSTEM_PROMPT,
            checkpointer=self.checkpointer,
            debug=VERBOSE_LOGGING  # Enable debug mode only when verbose logging is on
        )

    
    def stream(self, *args, **kwargs) -> str:
        return self.agent.stream(*args, **kwargs)
    
    async def astream(self, *args, **kwargs) -> str:
        return await self.agent.astream(*args, **kwargs)

    def invoke(self, *args, **kwargs) -> str:

        # logger.info(f"WorkerAgent.invoke called with question: {question}")
        
        # config['recursion_limit']=self.config['recursion_limit']
        # logger.info("Calling agent.invoke...")
        res= self.agent.invoke(*args, **kwargs)
        # logger.info(f"Agent response: {res}")
        # 
        r=res['messages'][-1].content
        # logger.info(f"Final response content: {r}")
        return r

    # def chat(self, question: str, thread_id: str = None) -> str:
    def chat(self, message: str, session_id: str = None, document_ids: List[str] = None) -> tuple[str, List[Document]]:
        question = message
        thread_id = session_id

        # initial_input={"messages": [HumanMessage(content=question)]}
        # logger.info(f"Initial input: {initial_input}")

        state = {
            "messages": [HumanMessage(content=question)],
            "context": [],
            "document_ids": document_ids
        }

        config = {"configurable": {}}
        config['configurable']['thread_id']=thread_id
        # logger.info(f"Config: {config}")
        # Clear previous sources
        self.last_sources = []
        if VERBOSE_LOGGING:
            response= ""
            for event in self.agent.stream(state, config, stream_mode="values"):
                try:
                    event['messages'][-1].pretty_print()
                except:
                    console.print(f"event: {event['messages'][-1]}")
                
                if event['messages'][-1].type == "ai":
                    response+= event['messages'][-1].content
        else:
            response= self.invoke(state, config=config)
            # Return the sources from the last query
        return response, self.last_sources

# Example usage
if __name__ == "__main__":
    # try:
    # agent = RAGAgent()
    agent = WorkerAgent(config_path="config.yaml")

    print("RAG Agent with Source Retrieval")
    print("Type 'q' to exit\n")
    
    while True:
        try:
            user_input = input("You: ")
        except EOFError:
            print("\n❌ No input available. Please run this script in an interactive terminal.")
            break
        
        if user_input.lower() in ['q', 'quit', 'exit', 'bye']:
            print("👋 Goodbye!")
            break
        
        response, sources = agent.chat(user_input)
        
        # Render the response as markdown
        console.print("\n"+"-"*100)
        console.print("\n[bold blue]Bot:[/bold blue]")
        render_markdown(response)
        console.print("\n"+"-"*100)
        
        if sources:
            console.print("\n"+"~"*20+" Sources "+"~"*20+"\n")
            console.print("\n[bold green]Sources:[/bold green]")
            for i, source in enumerate(sources, 1):
                console.print(f"{i}. [bold]{source.metadata.get('filename', 'Unknown')}[/bold]")
                console.print(f"   Metadata: {source.metadata}")
                console.print(f"   Content: {source.page_content[:500]}...")
                console.print()
            console.print("\n"+"~"*20+" End of Sources "+"~"*20+"\n")
            
    # except Exception as e:
    #     print(f"❌ Error: {e}")

