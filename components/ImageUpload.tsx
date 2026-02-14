
import React, { useState, useRef } from 'react';

interface ImageUploadProps {
  onImageSelected: (base64: string) => void;
  currentImage?: string;
  label: string;
}

const ImageUpload: React.FC<ImageUploadProps> = ({ onImageSelected, currentImage, label }) => {
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState<string | null>(currentImage || null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const base64 = e.target?.result as string;
        setPreview(base64);
        onImageSelected(base64);
      };
      reader.readAsDataURL(file);
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = () => {
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    handleFile(file);
  };

  return (
    <div className="space-y-2">
      <label className="text-[10px] text-gray-500 font-black uppercase tracking-widest">{label}</label>
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`relative h-32 w-full border-2 border-dashed rounded-xl flex flex-col items-center justify-center transition-all cursor-pointer overflow-hidden ${
          isDragging ? 'border-red-600 bg-red-600/10' : 'border-white/10 bg-black/40 hover:border-white/20'
        }`}
      >
        {preview ? (
          <img src={preview} alt="Preview" className="absolute inset-0 w-full h-full object-cover opacity-60" />
        ) : (
          <div className="flex flex-col items-center text-gray-500">
            <i className="fa-solid fa-cloud-arrow-up text-xl mb-2"></i>
            <span className="text-[10px] font-bold uppercase">Click or Drag Image</span>
          </div>
        )}
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept="image/*"
          onChange={(e) => e.target.files && handleFile(e.target.files[0])}
        />
        {preview && (
          <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 bg-black/60 transition-opacity">
            <span className="text-[10px] text-white font-black uppercase">Change Image</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImageUpload;
