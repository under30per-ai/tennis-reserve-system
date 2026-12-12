'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import clsx from 'clsx';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_IMAGES = 10;

interface ImageUploadProps {
  currentImageUrls?: string[];
  onImagesChange: (files: File[], existingUrls: string[]) => void;
  error?: string | null;
}

interface PreviewItem {
  type: 'existing' | 'new';
  url: string;
  file?: File;
}

export default function ImageUpload({ currentImageUrls = [], onImagesChange, error }: ImageUploadProps) {
  const [existingUrls, setExistingUrls] = useState<string[]>(currentImageUrls);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync when currentImageUrls prop changes (e.g. initial load)
  useEffect(() => {
    setExistingUrls(currentImageUrls);
  }, [currentImageUrls]);

  // Cleanup blob URLs
  useEffect(() => {
    return () => {
      newPreviews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [newPreviews]);

  const totalCount = existingUrls.length + newFiles.length;
  const canAdd = totalCount < MAX_IMAGES;

  const notifyChange = useCallback(
    (files: File[], urls: string[]) => {
      onImagesChange(files, urls);
    },
    [onImagesChange]
  );

  const validate = useCallback((file: File): string | null => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return 'JPEG、PNG、WebP のみアップロード可能です';
    }
    if (file.size > MAX_SIZE) {
      return '画像サイズは 5MB 以下にしてください';
    }
    return null;
  }, []);

  const addFiles = useCallback(
    (files: File[]) => {
      const remaining = MAX_IMAGES - existingUrls.length - newFiles.length;
      if (remaining <= 0) {
        setValidationError(`画像は最大${MAX_IMAGES}枚までです`);
        return;
      }

      const toAdd: File[] = [];
      const previews: string[] = [];

      for (const file of files.slice(0, remaining)) {
        const err = validate(file);
        if (err) {
          setValidationError(err);
          return;
        }
        toAdd.push(file);
        previews.push(URL.createObjectURL(file));
      }

      if (files.length > remaining) {
        setValidationError(`画像は最大${MAX_IMAGES}枚までです。${remaining}枚のみ追加しました`);
      } else {
        setValidationError(null);
      }

      const updatedFiles = [...newFiles, ...toAdd];
      const updatedPreviews = [...newPreviews, ...previews];
      setNewFiles(updatedFiles);
      setNewPreviews(updatedPreviews);
      notifyChange(updatedFiles, existingUrls);
    },
    [existingUrls, newFiles, newPreviews, validate, notifyChange]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const files = Array.from(e.dataTransfer.files);
      if (files.length > 0) addFiles(files);
    },
    [addFiles]
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      if (files.length > 0) addFiles(files);
      if (inputRef.current) inputRef.current.value = '';
    },
    [addFiles]
  );

  const removeExisting = useCallback(
    (index: number) => {
      const updated = existingUrls.filter((_, i) => i !== index);
      setExistingUrls(updated);
      setValidationError(null);
      notifyChange(newFiles, updated);
    },
    [existingUrls, newFiles, notifyChange]
  );

  const removeNew = useCallback(
    (index: number) => {
      URL.revokeObjectURL(newPreviews[index]);
      const updatedFiles = newFiles.filter((_, i) => i !== index);
      const updatedPreviews = newPreviews.filter((_, i) => i !== index);
      setNewFiles(updatedFiles);
      setNewPreviews(updatedPreviews);
      setValidationError(null);
      notifyChange(updatedFiles, existingUrls);
    },
    [newFiles, newPreviews, existingUrls, notifyChange]
  );

  const items: PreviewItem[] = [
    ...existingUrls.map((url) => ({ type: 'existing' as const, url })),
    ...newFiles.map((file, i) => ({ type: 'new' as const, url: newPreviews[i], file })),
  ];

  const displayError = validationError ?? error;

  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-net-gray">
        商品画像 ({totalCount}/{MAX_IMAGES})
      </label>

      <div className="grid grid-cols-5 gap-2">
        {items.map((item, idx) => {
          const isExisting = item.type === 'existing';
          const removeIndex = isExisting ? idx : idx - existingUrls.length;
          return (
            <div key={item.url} className="relative group">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={item.url}
                alt={`画像${idx + 1}`}
                className="w-full aspect-square object-cover rounded-lg border border-gray-300"
              />
              {idx === 0 && (
                <span className="absolute top-1 left-1 bg-court-green text-white text-[10px] px-1 rounded">
                  メイン
                </span>
              )}
              <button
                type="button"
                onClick={() => (isExisting ? removeExisting(removeIndex) : removeNew(removeIndex))}
                className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-red-500 text-white rounded-full text-xs flex items-center justify-center hover:bg-red-600 transition-colors opacity-0 group-hover:opacity-100"
              >
                x
              </button>
            </div>
          );
        })}

        {canAdd && (
          <div
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={clsx(
              'w-full aspect-square border-2 border-dashed rounded-lg flex flex-col items-center justify-center cursor-pointer transition-colors',
              dragOver ? 'border-court-grass bg-green-50' : 'border-gray-300 hover:border-gray-400'
            )}
          >
            <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            <p className="text-[10px] text-gray-400 mt-1">追加</p>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={handleChange}
        className="hidden"
      />

      {items.length === 0 && (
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
          <p className="text-xs text-gray-400 mt-1">JPEG, PNG, WebP / 5MB以下 / 最大{MAX_IMAGES}枚</p>
        </div>
      )}

      {displayError && <p className="text-sm text-red-500">{displayError}</p>}
    </div>
  );
}
