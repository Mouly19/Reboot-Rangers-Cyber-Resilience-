import { useEffect, useState } from 'react';
import { FileCode2, FolderTree, X } from 'lucide-react';

interface WorkspaceFile {
  path: string;
  content: string;
}

export function WorkspaceFilesModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch('/api/workspace-files')
      .then((r) => r.json())
      .then((data: { files: WorkspaceFile[] }) => {
        const sorted = [...data.files].sort((a, b) => a.path.localeCompare(b.path));
        setFiles(sorted);
        if (sorted.length > 0 && !selectedPath) {
          setSelectedPath(sorted[0].path);
        }
      })
      .finally(() => setLoading(false));
  }, [open, selectedPath]);

  if (!open) return null;

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Project Repository Files"
    >
      <div className="flex h-[82vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <FolderTree className="h-4 w-4 text-slate-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Self-Healing Infrastructure Project Files
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label="Close file explorer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[260px_1fr]">
          <div className="overflow-y-auto border-b border-slate-200 bg-slate-50 p-3 md:border-r md:border-b-0">
            {loading && files.length === 0 ? (
              <p className="px-2 py-4 text-xs text-slate-500">Loading workspace files...</p>
            ) : (
              <ul className="space-y-0.5">
                {files.map((file) => {
                  const active = file.path === activeFile?.path;
                  return (
                    <li key={file.path}>
                      <button
                        type="button"
                        onClick={() => setSelectedPath(file.path)}
                        className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors ${
                          active
                            ? 'bg-slate-900 font-medium text-white'
                            : 'text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-75" />
                        <span className="truncate font-mono">{file.path}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex min-h-0 flex-col bg-white">
            <div className="border-b border-slate-200 px-5 py-2.5 text-xs font-mono text-slate-600">
              {activeFile ? activeFile.path : 'Select a file'}
            </div>
            <pre className="min-h-0 flex-1 overflow-auto p-5 text-xs leading-relaxed text-slate-800 font-mono">
              {activeFile ? activeFile.content : ''}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
