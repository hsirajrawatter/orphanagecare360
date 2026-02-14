
import React, { useState, useEffect, useRef } from 'react';
import { getSmartChatResponse } from '../services/aiModels';
import { Child, Resource } from '../types';

interface ChatbotProps {
  childrenData: Child[];
  resourcesData: Resource[];
}

const Chatbot: React.FC<ChatbotProps> = ({ childrenData, resourcesData }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [messages, setMessages] = useState<{ text: string, sender: 'user' | 'ai' }[]>([
    { text: "Operational. I am O360 Neural Agent. How can I assist with child analytics or logistics?", sender: 'ai' }
  ]);
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!input.trim() || isTyping) return;

    const userMsg = input;
    setMessages(prev => [...prev, { text: userMsg, sender: 'user' }]);
    setInput('');
    setIsTyping(true);

    try {
      const response = await getSmartChatResponse(userMsg, { 
        children: childrenData, 
        resources: resourcesData 
      });
      setMessages(prev => [...prev, { text: response || "No specific data match found.", sender: 'ai' }]);
    } catch (error) {
      setMessages(prev => [...prev, { text: "Connection anomaly. Please retry.", sender: 'ai' }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <>
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="fixed bottom-8 right-8 w-16 h-16 bg-indigo-600 text-white rounded-2xl shadow-2xl shadow-indigo-600/40 flex items-center justify-center z-50 hover:scale-110 active:scale-95 transition-all"
      >
        <i className={`fa-solid ${isOpen ? 'fa-xmark' : 'fa-microchip'} text-2xl`}></i>
      </button>

      {isOpen && (
        <div className="fixed bottom-28 right-8 w-80 md:w-[400px] h-[600px] bg-[#0a0f1d] border border-slate-800 rounded-[2.5rem] shadow-2xl flex flex-col z-50 animate-in slide-in-from-bottom-5 duration-400 overflow-hidden">
          <div className="p-6 bg-slate-900/50 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-600/20">
                <i className="fa-solid fa-robot text-white text-sm"></i>
              </div>
              <div>
                <p className="font-black text-sm text-white uppercase tracking-tight">O360 Intelligence</p>
                <p className="text-[10px] text-emerald-500 font-black uppercase flex items-center tracking-widest mt-0.5">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full mr-2 animate-pulse"></span> Neural Link Active
                </p>
              </div>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[90%] px-5 py-3 rounded-2xl text-[13px] leading-relaxed font-medium ${
                  msg.sender === 'user' ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/10' : 'bg-slate-900/80 text-slate-200 border border-slate-800'
                } whitespace-pre-line`}>
                  {msg.text}
                </div>
              </div>
            ))}
            {isTyping && (
              <div className="flex justify-start">
                <div className="bg-slate-900 px-5 py-4 rounded-2xl flex space-x-1.5 border border-slate-800">
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce"></div>
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:0.2s]"></div>
                  <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:0.4s]"></div>
                </div>
              </div>
            )}
          </div>

          <div className="p-6 border-t border-slate-800 bg-[#020617]">
            <div className="flex items-center space-x-3">
              <input 
                type="text" 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Ask O360 Intelligence..."
                className="flex-1 bg-slate-900 border border-slate-800 rounded-2xl px-5 py-4 text-sm focus:outline-none focus:border-indigo-600 transition-all font-medium text-white"
              />
              <button 
                onClick={handleSend}
                disabled={isTyping}
                className="w-14 h-14 bg-indigo-600/10 hover:bg-indigo-600 text-indigo-500 hover:text-white rounded-2xl flex items-center justify-center transition-all disabled:opacity-50"
              >
                <i className="fa-solid fa-paper-plane text-sm"></i>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Chatbot;
