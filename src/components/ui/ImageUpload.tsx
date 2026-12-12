'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import clsx from 'clsx';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB

interface ImageUploadProps {
  currentImageUrl?: string | null;
  onFileSelect: (file: File | null) => void;
  onRemove?: () => void;
  error?: string | null;
}

export default function ImageUpload({ currentImageUrl, onFileSelect, onRemove, error }: ImageUploadProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Show current image as default preview
  const displayUrl = preview ?? currentImageUrl ?? null;

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const validate = useCallback((file: File): string | null => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return 'JPEG、PNG、WebP のみアップロード可能です';
    }
    if (file.size > MAX_SIZE) {
      return '画像サイズは 5MB 以下にしてください';
    }
    return null;
  }, []);

  const handleFile = useCallback(
    (file: File) => {
      const err = validate(file);
      if (err) {
        setValidationError(err);
        return;
      }
      setValidationError(null);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(file));
      onFileSelect(file);
    },
    [validate, onFileSelect, preview]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleRemove = useCallback(() => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setValidationError(null);
    onFileSelect(null);
    if (inputRef.current) inputRef.current.value = '';
    onRemove?.();
  }, [preview, onFileSelect, onRemove]);

  const displayError = validationError ?? error;

  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-net-gray">商品画像</label>

      {displayUrl ? (
        <div className="relative inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={displayUrl} alt="プレビュー" className="w-48 h-48 object-cover rounded-lg border border-gray-300" />
          <button
            type="button"
            onClick={handleRemove}
            className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full text-xs flex items-center justify-center hover:bg-red-600 transition-colors"
          >
            x
          </button>
        </div>
      ) : (
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={clsx(
            'w-full border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors',
            dragOver ? 'border-court-grass bg-green-50' : 'border-gray-300 hover:border-gray-400'
          )}
        >
          <p className="text-sm text-gray-500">クリックまたはドラッグ&ドロップで画像を選択</p>
          <p className="text-xs text-gray-400 mt-1">JPEG, PNG, WebP / 5MB以下</p>
        </div>
      )}

      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handleChange} className="hidden" />

      {displayError && <p className="text-sm text-red-500">{displayError}</p>}
    </div>
  );
}
