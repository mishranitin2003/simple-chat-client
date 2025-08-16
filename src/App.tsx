// ChatClient.tsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { toast, Toaster } from 'react-hot-toast';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const ChatClient: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authToken, setAuthToken] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // API Configuration
  const API_BASE = process.env.REACT_APP_API_URL || 'http://localhost:8000';
  const API_ENDPOINTS = {
    login: `${API_BASE}/api/v1/auth/login`,
    chat: `${API_BASE}/api/v1/chat/completions`,
    stream: `${API_BASE}/api/v1/chat/completions/stream`
  };

  // Login handler
  const handleLogin = async (username: string, password: string) => {
    try {
      const response = await fetch(API_ENDPOINTS.login, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json();
      if (data.access_token) {
        localStorage.setItem('authToken', data.access_token);
        setAuthToken(data.access_token);
        setIsAuthenticated(true);
        toast.success('Login successful!');
      } else {
        toast.error('Login failed. Please check your credentials.');
      }
    } catch (error) {
      toast.error('Login failed. Please try again.');
    }
  };

  // Stream handler
  const handleStreamResponse = useCallback(async (message: string) => {
    // Remove loading message if present
    setMessages(prev => {
      if (prev.length > 0 && prev[prev.length - 1].role === 'assistant' && prev[prev.length - 1].content === '...') {
        return prev.slice(0, -1);
      }
      return prev;
    });

    // Add loading indicator
    setMessages(prev => [...prev, { role: 'assistant', content: '...', timestamp: new Date() }]);

    try {
      const response = await fetch(API_ENDPOINTS.stream, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${authToken}`
        },
        body: JSON.stringify({
          messages: [
            { role: 'user', content: message }
          ],
          stream: true
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      if (!reader) {
        throw new Error('No reader available');
      }

      const decoder = new TextDecoder();
      let assistantResponse = '';
      let done = false;

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;

        if (value) {
          const chunk = decoder.decode(value, { stream: true });
          // Split into lines and process each "data: " line
          const lines = chunk.split('\n');
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const jsonStr = line.slice(6).trim();
              if (jsonStr === '[DONE]') continue;
              try {
                const data = JSON.parse(jsonStr);
                if (data.choices?.[0]?.delta?.content) {
                  assistantResponse += data.choices[0].delta.content;
                  setMessages(prev => {
                    // Replace the loading message with the new content
                    const newMessages = [...prev];
                    const lastIdx = newMessages.length - 1;
                    if (lastIdx >= 0 && newMessages[lastIdx].role === 'assistant') {
                      newMessages[lastIdx] = {
                        ...newMessages[lastIdx],
                        content: assistantResponse
                      };
                    } else {
                      newMessages.push({
                        role: 'assistant',
                        content: assistantResponse,
                        timestamp: new Date()
                      });
                    }
                    return newMessages;
                  });
                }
              } catch (e) {
                console.error('Failed to parse JSON:', jsonStr);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Stream error:', error);
      // Replace loading message with error
      setMessages(prev => {
        const newMessages = [...prev];
        const lastIdx = newMessages.length - 1;
        if (lastIdx >= 0 && newMessages[lastIdx].role === 'assistant' && newMessages[lastIdx].content === '...') {
          newMessages[lastIdx].content = 'Error: Could not get response.';
        }
        return newMessages;
      });
    }
    setIsLoading(false);
  }, [authToken]);

  // Submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputMessage.trim() || isLoading) return;

    const newMessage: Message = {
      role: 'user',
      content: inputMessage,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, newMessage]);
    setInputMessage('');
    setIsLoading(true);

    await handleStreamResponse(inputMessage);
  };

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Auth check
  useEffect(() => {
    const token = localStorage.getItem('authToken');
    if (token) {
      setAuthToken(token);
      setIsAuthenticated(true);
    }
  }, []);

  // Styles
  const inputStyle = {
    padding: '10px',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '16px',
    width: '100%',
    marginBottom: '10px'
  };

  const buttonStyle = {
    padding: '10px 20px',
    borderRadius: '4px',
    border: 'none',
    backgroundColor: '#007bff',
    color: 'white',
    cursor: 'pointer',
    fontSize: '16px'
  };

  return (
    <div style={{
      maxWidth: '800px',
      margin: '0 auto',
      padding: '20px',
      fontFamily: 'Arial, sans-serif'
    }}>
      <Toaster position="top-right" />
      
      {!isAuthenticated ? (
        <div style={{
          padding: '20px',
          borderRadius: '8px',
          boxShadow: '0 2px 10px rgba(0,0,0,0.1)'
        }}>
          <h2>Login to Chat</h2>
          <form onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.currentTarget);
            handleLogin(
              formData.get('username') as string,
              formData.get('password') as string
            );
          }}>
            <input
              name="username"
              placeholder="Username"
              style={inputStyle}
              required
            />
            <input
              name="password"
              type="password"
              placeholder="Password"
              style={inputStyle}
              required
            />
            <button type="submit" style={buttonStyle}>
              Login
            </button>
          </form>
        </div>
      ) : (
        <div style={{
          height: '80vh',
          display: 'flex',
          flexDirection: 'column',
          border: '1px solid #e0e0e0',
          borderRadius: '8px',
          overflow: 'hidden'
        }}>
          <div style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px',
            backgroundColor: '#f5f5f5'
          }}>
            {messages.map((msg, index) => (
              <div key={index} style={{
                marginBottom: '10px',
                textAlign: msg.role === 'user' ? 'right' : 'left'
              }}>
                <div style={{
                  display: 'inline-block',
                  padding: '10px 15px',
                  borderRadius: '15px',
                  backgroundColor: msg.role === 'user' ? '#007bff' : '#e9ecef',
                  color: msg.role === 'user' ? 'white' : 'black',
                  maxWidth: '70%',
                  wordBreak: 'break-word'
                }}>
                  {msg.content}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          
          <form onSubmit={handleSubmit} style={{
            padding: '20px',
            borderTop: '1px solid #e0e0e0',
            backgroundColor: 'white'
          }}>
            <div style={{ display: 'flex', gap: '10px' }}>
              <input
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                placeholder="Type your message..."
                style={{ ...inputStyle, flex: 1 }}
                disabled={isLoading}
              />
              <button
                type="submit"
                style={{ ...buttonStyle, alignSelf: 'flex-end' }}
                disabled={isLoading}
              >
                {isLoading ? 'Sending...' : 'Send'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ChatClient;
