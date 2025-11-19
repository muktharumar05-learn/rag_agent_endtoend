import React, { useState, useEffect, useRef } from 'react';
import { Button, Input, message as antdMessage, Tooltip, Table, Spin } from 'antd';
import { SendOutlined, MessageOutlined, LoadingOutlined, FileTextOutlined, DeleteOutlined } from '@ant-design/icons';
import { useMutation, useQuery } from '@tanstack/react-query';
import { chatAPI, documentsAPI } from '../services/api';
import { marked } from 'marked';

const { TextArea } = Input;

const generateSessionId = () => {
  return 'session_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();
};

// Function to parse markdown table and convert to Ant Design Table format
const parseMarkdownTable = (text) => {
  const lines = text.split('\n');
  const tableLines = [];
  let inTable = false;
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    
    // Check if line is a table row (contains |)
    if (line.includes('|') && line.length > 0) {
      if (!inTable) {
        inTable = true;
      }
      tableLines.push(line);
    } else if (inTable && line.length === 0) {
      // Empty line might end the table
      break;
    } else if (inTable && !line.includes('|')) {
      // Non-table line ends the table
      break;
    }
  }
  
  if (tableLines.length < 2) return null;
  
  // Parse header
  const headerLine = tableLines[0];
  const headers = headerLine.split('|')
    .map(h => h.trim())
    .filter(h => h.length > 0);
  
  // Skip separator line (second line with dashes)
  const dataLines = tableLines.slice(2);
  
  // Parse data rows
  const dataSource = dataLines.map((line, index) => {
    const cells = line.split('|')
      .map(c => c.trim())
      .filter(c => c.length > 0);
    
    const row = { key: index };
    headers.forEach((header, i) => {
      row[header] = cells[i] || '';
    });
    return row;
  });
  
  // Create columns for Ant Design Table
  const columns = headers.map(header => ({
    title: header,
    dataIndex: header,
    key: header,
    render: (text) => {
      if (!text) return '-';
      // Convert **text** to bold HTML
      const boldText = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
      return <span dangerouslySetInnerHTML={{ __html: boldText }} />;
    },
  }));
  
  return { columns, dataSource };
};

// Function to render markdown content with table support
const renderMarkdownContent = (text) => {
  // First, try to extract and render tables
  const tableRegex = /(\|.*\|[\s\S]*?)(?=\n\n|\n[^|]|$)/g;
  const parts = [];
  let lastIndex = 0;
  let match;
  
  while ((match = tableRegex.exec(text)) !== null) {
    // Add text before table
    if (match.index > lastIndex) {
      const beforeText = text.slice(lastIndex, match.index);
      if (beforeText.trim()) {
        parts.push({
          type: 'text',
          content: beforeText.trim()
        });
      }
    }
    
    // Parse and add table
    const tableData = parseMarkdownTable(match[0]);
    if (tableData) {
      parts.push({
        type: 'table',
        content: tableData
      });
    } else {
      // If table parsing fails, treat as text
      parts.push({
        type: 'text',
        content: match[0].trim()
      });
    }
    
    lastIndex = match.index + match[0].length;
  }
  
  // Add remaining text
  if (lastIndex < text.length) {
    const remainingText = text.slice(lastIndex);
    if (remainingText.trim()) {
      parts.push({
        type: 'text',
        content: remainingText.trim()
      });
    }
  }
  
  // If no tables found, return original text
  if (parts.length === 0) {
    return { type: 'text', content: text };
  }
  
  return parts;
};

const ChatInterface = ({ selectedFiles, onCitationClick }) => {
  const [message, setMessage] = useState('');
  const [messages, setMessages] = useState([]);
  const [sessionId] = useState(() => generateSessionId());
  const messagesEndRef = useRef(null);

  const { data: documentsData } = useQuery({
    queryKey: ['documents'],
    queryFn: documentsAPI.getDocuments,
    retry: 2,
  });

  const sendMessageMutation = useMutation({
    mutationFn: (messageData) => {
      const documentIds = selectedFiles && selectedFiles.length > 0 
        ? selectedFiles.map(file => file.document_id)
        : documentsData?.documents?.map(doc => doc.document_id) || [];
      
      return chatAPI.sendMessage(messageData.message, documentIds, sessionId);
    },
    retry: (failureCount, error) => {
      if (failureCount < 2 && error.message.includes('Network error')) {
        return true;
      }
      return false;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000), 
    onSuccess: (response) => {
      const userMessage = {
        id: Date.now(),
        text: message,
        timestamp: new Date(),
        isUser: true,
      };
      
      const aiMessage = {
        id: Date.now() + 1,
        text: response.response,
        sources: response.sources,
        timestamp: new Date(),
        isUser: false,
      };
      
      setMessages(prev => [...prev, userMessage, aiMessage]);
      setMessage('');
      antdMessage.success('Message sent successfully!');
    },
    onError: (error) => {
      console.error('Error sending message:', error);
      antdMessage.error('Failed to send message. Please try again.');
      
      const userMessage = {
        id: Date.now(),
        text: message,
        timestamp: new Date(),
        isUser: true,
      };
      
      setMessages(prev => [...prev, userMessage]);
      setMessage('');
    },
  });

  const handleSendMessage = () => {
    if (message.trim() && !sendMessageMutation.isPending) {
      sendMessageMutation.mutate({ message: message.trim() });
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    setMessage('');
    antdMessage.success('Chat cleared successfully!');
  };

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  return (
    <>
      {/* Chat Header with Clear Button */}
      {messages.length > 0 && (
        <div style={{
          padding: '12px 24px',
          borderBottom: '1px solid #e0e0e0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: '#FFFFFF'
        }}>
          <div style={{
            fontSize: '16px',
            fontWeight: '600',
            color: '#333333'
          }}>
            Chat History
          </div>
          <Button
            icon={<DeleteOutlined />}
            onClick={handleClearChat}
            type="text"
            size="small"
            style={{
              color: '#ff4d4f',
              fontSize: '14px',
              fontWeight: '500',
              padding: '4px 12px',
              height: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              borderRadius: '6px',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={(e) => {
              e.target.style.backgroundColor = '#fff2f0';
              e.target.style.color = '#ff7875';
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = 'transparent';
              e.target.style.color = '#ff4d4f';
            }}
          >
            Clear Chat
          </Button>
        </div>
      )}
      
      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="empty-chat">
            <MessageOutlined className="empty-chat-icon" />
            <div>Start a conversation by typing a message below</div>
          </div>
        ) : (
          <div>
            {messages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  marginBottom: '12px',
                  padding: '12px 16px',
                  background: msg.isUser ? '#eeeffa' : '#FFFFFF',
                  color: msg.isUser ? '#333333' : '#262626',
                  borderRadius: '18px',
                  maxWidth: 'max-content',
                  marginLeft: msg.isUser ? 'auto' : '0',
                  marginRight: msg.isUser ? '0' : 'auto',
                  boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                }}
              >
                <div>
                  {(() => {
                    const content = renderMarkdownContent(msg.text);
                    
                    if (content.type === 'text') {
                      // Simple text content
                      return <div dangerouslySetInnerHTML={{ __html: marked(content.content) }} />;
                    } else if (Array.isArray(content)) {
                      // Mixed content with tables
                      return content.map((part, index) => {
                        if (part.type === 'text') {
                          return (
                            <div 
                              key={index}
                              dangerouslySetInnerHTML={{ __html: marked(part.content) }}
                              style={{ marginBottom: part.type === 'table' ? '16px' : '0' }}
                            />
                          );
                        } else if (part.type === 'table') {
                          return (
                            <div key={index} style={{ margin: '16px 0', overflowX: 'auto' }}>
                              <Table
                                columns={part.content.columns}
                                dataSource={part.content.dataSource}
                                pagination={false}
                                size="small"
                                bordered
                                style={{
                                  fontSize: '14px',
                                  backgroundColor: '#F5F5F5',
                                  color: '#000000',
                                  
                                }}
                              />
                            </div>
                          );
                        }
                        return null;
                      });
                    }
                    
                    return <div dangerouslySetInnerHTML={{ __html: marked(msg.text) }} />;
                  })()}
                </div>
                {msg.sources && msg.sources.length > 0 && (
                  <div style={{ 
                    marginTop: '12px', 
                    paddingTop: '12px', 
                    borderTop: msg.isUser ? '1px solid rgba(255,255,255,0.3)' : '1px solid #E9ECEF',
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center'
                  }}>
                    <div style={{ 
                      fontSize: '14px', 
                      color: msg.isUser ? 'rgba(255,255,255,0.8)' : '#8E8E8E',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <FileTextOutlined />
                      <span>Sources:</span>
                    </div>
                    {msg.sources.map((source, index) => (
                      <Tooltip
                        key={index}
                        title={
                          <div style={{ fontSize: '14px', lineHeight: '1.4' }}>
                            {source.content}
                          </div>
                        }
                        placement="top"
                        overlayStyle={{ maxWidth: '500px', zIndex: 9999 }}
                        trigger="hover"
                        mouseEnterDelay={0.3}
                        mouseLeaveDelay={0.1}
                      >
                        <div
                          className="citation-clickable"
                          style={{
                            background: msg.isUser ? 'rgba(255,255,255,0.2)' : '#F0F0F0',
                            color: msg.isUser ? '#FFFFFF' : '#262626',
                            padding: '4px 8px',
                            borderRadius: '12px',
                            fontSize: '13px',
                            cursor: 'pointer',
                            border: msg.isUser ? '1px solid rgba(255,255,255,0.3)' : '1px solid #DBDBDB',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            position: 'relative'
                          }}
                          onMouseEnter={(e) => {
                            e.target.style.background = msg.isUser ? 'rgba(255,255,255,0.3)' : '#E9ECEF';
                            e.target.style.transform = 'translateY(-1px)';
                          }}
                          onMouseLeave={(e) => {
                            e.target.style.background = msg.isUser ? 'rgba(255,255,255,0.2)' : '#F0F0F0';
                            e.target.style.transform = 'translateY(0)';
                          }}
                          onClick={() => {
                            if (onCitationClick) {
                              const textToHighlight = source.content.trim();
                              
                              // Enhanced filename matching with multiple strategies
                              let matchingFile = null;
                              
                              // Strategy 1: Exact filename match
                              matchingFile = selectedFiles.find(file => 
                                file.filename === source.filename
                              );
                              
                              // Strategy 2: Check in all documents if not found in selected files
                              if (!matchingFile && documentsData?.documents) {
                                matchingFile = documentsData.documents.find(doc => 
                                  doc.filename === source.filename
                                );
                              }
                              
                              // Strategy 3: Partial filename match (remove extensions and compare)
                              if (!matchingFile && source.filename) {
                                const sourceBaseName = source.filename.replace(/\.[^/.]+$/, '').toLowerCase();
                                matchingFile = selectedFiles.find(file => 
                                  file.filename.replace(/\.[^/.]+$/, '').toLowerCase() === sourceBaseName
                                );
                                
                                if (!matchingFile && documentsData?.documents) {
                                  matchingFile = documentsData.documents.find(doc => 
                                    doc.filename.replace(/\.[^/.]+$/, '').toLowerCase() === sourceBaseName
                                  );
                                }
                              }
                              
                              // Strategy 4: Case-insensitive filename match
                              if (!matchingFile && source.filename) {
                                const sourceFilenameLower = source.filename.toLowerCase();
                                matchingFile = selectedFiles.find(file => 
                                  file.filename.toLowerCase() === sourceFilenameLower
                                );
                                
                                if (!matchingFile && documentsData?.documents) {
                                  matchingFile = documentsData.documents.find(doc => 
                                    doc.filename.toLowerCase() === sourceFilenameLower
                                  );
                                }
                              }
                               
                              const sourceWithContext = {
                                ...source,
                                document_id: matchingFile?.document_id || 'unknown',
                                filename: source.filename || 'Unknown Document',
                                chunk_number: source.chunk_number || 0,
                                total_chunks: source.total_chunks || 0
                              };
                              
                              onCitationClick(sourceWithContext, textToHighlight);
                            }
                          }}
                        >
                          <span style={{ fontWeight: '600' }}>{source.chunk_number}</span>
                          <span style={{ 
                            fontSize: '10px', 
                            opacity: 0.7,
                            marginLeft: '4px'
                          }}>
                            📄
                          </span>
                        </div>
                      </Tooltip>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {/* Invisible element to scroll to */}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>
      {sendMessageMutation.isPending && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 2000
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              padding: '16px 20px',
              borderRadius: '12px',
              boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <Spin size="large" />
            <span style={{ color: '#262626', fontWeight: 500 }}>Generating response...</span>
          </div>
        </div>
      )}
      
      <div className="chat-input-container">
        <div className="input-with-button">
          <div className="textarea-container">
            <TextArea
              className="message-input"
              placeholder="Type your message here..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              autoSize={{ minRows: 4, maxRows: 6 }}
            />
            <Button
              className="send-button-inline"
              type="primary"
              icon={sendMessageMutation.isPending ? <LoadingOutlined /> : <SendOutlined />}
              onClick={handleSendMessage}
              disabled={!message.trim() || sendMessageMutation.isPending}
              loading={sendMessageMutation.isPending}
            />
          </div>
        </div>
      </div>
    </>
  );
};

export default ChatInterface;
