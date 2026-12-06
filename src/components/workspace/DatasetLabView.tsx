import React, { useState } from 'react';
import { Database, Download, FileUp, Layers, Sparkles, Wand2 } from 'lucide-react';
import { apiDownload, apiRequest } from '../../lib/api';
import type { DatasetSummary, DatasetVersionRecord } from '../../types/datashield';
import { formatDateTime } from '../../lib/utils';
import { Button, FieldInput, FieldSelect, Panel, SectionHeader } from '../ui/primitives';

interface DatasetLabViewProps {
  datasets: DatasetSummary[];
  onDatasetsChanged: () => Promise<void>;
  onCreateExperimentForDataset: (datasetId: number) => void;
}

const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024;

export function DatasetLabView({
  datasets,
  onDatasetsChanged,
  onCreateExperimentForDataset,
}: DatasetLabViewProps) {
  const [selectedDatasetId, setSelectedDatasetId] = useState<number | null>(
    datasets[0]?.id ?? null
  );
  const [inspectData, setInspectData] = useState<{
    dataset: DatasetSummary;
    versions: DatasetVersionRecord[];
  } | null>(null);

  // Upload form state
  const [uploadName, setUploadName] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadFormat, setUploadFormat] = useState<'csv' | 'json'>('csv');
  const [rawContent, setRawContent] = useState('');
  const [detectedCols, setDetectedCols] = useState<string[]>([]);
  const [textColumn, setTextColumn] = useState('text');
  const [labelColumn, setLabelColumn] = useState('label');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const inspectDataset = async (id: number) => {
    setSelectedDatasetId(id);
    setMessage(null);
    try {
      const data = await apiRequest<{
        dataset: DatasetSummary;
        versions: DatasetVersionRecord[];
      }>(`/api/datasets/${id}`);
      setInspectData(data);
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to inspect dataset.',
      });
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setMessage(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setMessage({ type: 'error', text: 'File exceeds the 4.5 MB safety upload limit.' });
      return;
    }
    const lower = file.name.toLowerCase();
    const fmt: 'csv' | 'json' = lower.endsWith('.json') ? 'json' : 'csv';
    if (!lower.endsWith('.csv') && !lower.endsWith('.json')) {
      setMessage({ type: 'error', text: 'Only .csv and .json dataset files are permitted.' });
      return;
    }

    setUploadFormat(fmt);
    setUploadName(file.name.replace(/\.(csv|json)$/i, ''));
    const text = await file.text();
    setRawContent(text);

    // Quick header inspection for column selection
    try {
      if (fmt === 'csv') {
        const firstLine = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0] ?? '';
        const cols = firstLine
          .split(',')
          .map((c) => c.replace(/^"|"$/g, '').trim())
          .filter(Boolean);
        setDetectedCols(cols);
        if (cols.length > 0) {
          setTextColumn(cols.find((c) => /text|prompt|content|message/i.test(c)) ?? cols[0]);
          setLabelColumn(
            cols.find((c) => /label|class|category|target/i.test(c)) ?? cols[1] ?? ''
          );
        }
      } else {
        const parsed = JSON.parse(text);
        const arr = Array.isArray(parsed) ? parsed : parsed.data ?? parsed.samples ?? [];
        if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === 'object') {
          const cols = Object.keys(arr[0]);
          setDetectedCols(cols);
          setTextColumn(cols.find((c) => /text|prompt|content|message/i.test(c)) ?? cols[0]);
          setLabelColumn(
            cols.find((c) => /label|class|category|target/i.test(c)) ?? cols[1] ?? ''
          );
        }
      }
    } catch {
      setDetectedCols([]);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawContent.trim()) {
      setMessage({ type: 'error', text: 'Select a CSV or JSON file first.' });
      return;
    }
    setBusy(true);
    setUploadProgress(35);
    setMessage(null);
    try {
      const res = await apiRequest<{ dataset: DatasetSummary }>('/api/datasets/upload', {
        method: 'POST',
        body: {
          name: uploadName.trim() || 'Uploaded Corpus',
          description: uploadDescription.trim(),
          format: uploadFormat,
          content: rawContent,
          textColumn,
          labelColumn,
        },
      });
      setUploadProgress(100);
      setRawContent('');
      setUploadName('');
      setUploadDescription('');
      setDetectedCols([]);
      await onDatasetsChanged();
      await inspectDataset(res.dataset.id);
      setMessage({
        type: 'success',
        text: `Ingested "${res.dataset.name}" (${res.dataset.totalSamples} samples) as immutable Version 1.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setBusy(false);
      setTimeout(() => setUploadProgress(0), 1000);
    }
  };

  const handleSeedDemo = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiRequest<{ dataset: DatasetSummary }>('/api/datasets/seed-demo', {
        method: 'POST',
      });
      await onDatasetsChanged();
      await inspectDataset(res.dataset.id);
      setMessage({
        type: 'success',
        text: `Loaded 160-sample Demonstration Benchmark (${res.dataset.datasetUid}). Clearly labeled as demonstration data.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load demonstration corpus.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleNormalize = async () => {
    if (!inspectData) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiRequest<{ modifiedCount: number }>(`/api/datasets/${inspectData.dataset.id}/normalize`, {
        method: 'POST',
        body: {
          lowercase: false,
          collapseWhitespace: true,
          stripControlChars: true,
          removeEmpty: true,
        },
      });
      await onDatasetsChanged();
      await inspectDataset(inspectData.dataset.id);
      setMessage({
        type: 'success',
        text: `Created new normalized dataset version (${res.modifiedCount} records cleaned). Original Version 1 preserved.`,
      });
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Normalization failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (format: 'csv' | 'json', versionId?: number) => {
    if (!inspectData) return;
    try {
      const query = new URLSearchParams({ format });
      if (versionId) query.set('versionId', String(versionId));
      await apiDownload(
        `/api/datasets/${inspectData.dataset.id}/export?${query.toString()}`,
        `${inspectData.dataset.datasetUid}.${format}`
      );
    } catch (err) {
      setMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Export failed.',
      });
    }
  };

  const activeVersion = inspectData?.versions[0] ?? null;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Dataset Laboratory"
        description="Upload CSV or JSON corpora, map text and label columns, audit missing values and duplicates, normalize into immutable versions, and export cleaned datasets."
        actions={
          <Button variant="secondary" size="sm" onClick={handleSeedDemo} disabled={busy}>
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            Load 160-Sample Demo Benchmark
          </Button>
        }
      />

      {message && (
        <div
          className={`rounded-md border px-4 py-3 text-xs ${
            message.type === 'success'
              ? 'border-teal-500/40 bg-teal-950/30 text-teal-200'
              : 'border-red-500/40 bg-red-950/30 text-red-200'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload & Ingestion Panel */}
        <Panel className="lg:col-span-5 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
            <FileUp className="w-4 h-4 text-cyan-400" />
            Upload CSV or JSON Dataset
          </div>

          <form onSubmit={handleUploadSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Dataset File (.csv or .json · Max 4.5 MB · Max 5,000 rows)
              </label>
              <input
                type="file"
                accept=".csv,.json"
                onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-md file:border file:border-slate-700 file:bg-[#111d33] file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-100 hover:file:bg-[#172744] cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Dataset Name
              </label>
              <FieldInput
                value={uploadName}
                onChange={(e) => setUploadName(e.target.value)}
                placeholder="e.g., Support Triage Prompts Q4"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Text Column
                </label>
                {detectedCols.length > 0 ? (
                  <FieldSelect value={textColumn} onChange={(e) => setTextColumn(e.target.value)}>
                    {detectedCols.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </FieldSelect>
                ) : (
                  <FieldInput value={textColumn} onChange={(e) => setTextColumn(e.target.value)} />
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Label Column
                </label>
                {detectedCols.length > 0 ? (
                  <FieldSelect value={labelColumn} onChange={(e) => setLabelColumn(e.target.value)}>
                    <option value="">(Unlabeled)</option>
                    {detectedCols.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </FieldSelect>
                ) : (
                  <FieldInput value={labelColumn} onChange={(e) => setLabelColumn(e.target.value)} />
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Description (Optional)
              </label>
              <FieldInput
                value={uploadDescription}
                onChange={(e) => setUploadDescription(e.target.value)}
                placeholder="Corpus origin, domain, or annotation notes"
              />
            </div>

            {uploadProgress > 0 && (
              <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-400 transition-all duration-300"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={busy || !rawContent}>
              <Database className="w-4 h-4" />
              {busy ? 'Validating & Storing...' : 'Ingest Immutable Dataset'}
            </Button>
          </form>
        </Panel>

        {/* Dataset Inventory List */}
        <Panel className="lg:col-span-7 p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
            <h3 className="font-display text-sm font-semibold text-white">
              Registered Datasets ({datasets.length})
            </h3>
            <span className="text-xs text-slate-500">Original uploads are immutable</span>
          </div>

          {datasets.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-sm text-slate-400">
                No datasets in your workspace yet. Upload a CSV/JSON file or load the 160-sample demonstration benchmark.
              </p>
              <Button size="sm" variant="secondary" onClick={handleSeedDemo} disabled={busy}>
                Load Demonstration Benchmark
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/70 max-h-[360px] overflow-y-auto">
              {datasets.map((ds) => (
                <div
                  key={ds.id}
                  className={`py-3.5 px-3 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                    selectedDatasetId === ds.id ? 'bg-[#101d34]' : 'hover:bg-slate-800/30'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="font-mono text-xs text-cyan-400">{ds.datasetUid}</span>
                      <span className="text-slate-600">·</span>
                      <span className="font-medium text-white truncate">{ds.name}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
                      <span>{ds.totalSamples} samples</span>
                      <span aria-hidden="true">·</span>
                      <span>{ds.isDemonstration ? 'Demonstration Corpus' : 'User Uploaded'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Missing: {ds.missingCount}</span>
                      <span aria-hidden="true">·</span>
                      <span>Duplicates: {ds.duplicateCount}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ds.versionCount ?? 1} versions</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button size="sm" variant="secondary" onClick={() => inspectDataset(ds.id)}>
                      Inspect
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => onCreateExperimentForDataset(ds.id)}
                    >
                      New Experiment
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {/* Selected Dataset Inspection, Statistics, Versioning & Preview */}
      {inspectData && (
        <Panel className="p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs text-cyan-400">
                  {inspectData.dataset.datasetUid}
                </span>
                <span className="text-slate-600">·</span>
                <h3 className="font-display text-base font-semibold text-white">
                  {inspectData.dataset.name}
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Text column: <strong className="text-slate-200">{inspectData.dataset.textColumn}</strong> · Label column:{' '}
                <strong className="text-slate-200">{inspectData.dataset.labelColumn}</strong> · Provenance:{' '}
                <strong className="text-slate-200">
                  {inspectData.dataset.isDemonstration ? 'Curated Demonstration Benchmark' : 'User Upload'}
                </strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" onClick={handleNormalize} disabled={busy}>
                <Wand2 className="w-3.5 h-3.5" />
                Normalize Text (New Version)
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleExport('csv', activeVersion?.id)}
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleExport('json', activeVersion?.id)}
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </Button>
            </div>
          </div>

          {/* Dataset Stats & Label Distribution */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div className="p-3.5 rounded-md bg-[#060c18] border border-slate-800/80">
              <div className="text-xs text-slate-400">Total Samples</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {inspectData.dataset.totalSamples}
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-[#060c18] border border-slate-800/80">
              <div className="text-xs text-slate-400">Avg Word Count</div>
              <div className="mt-1 font-mono text-lg font-semibold text-white tabular-nums">
                {inspectData.dataset.stats?.avgWordCount ?? '—'}
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-[#060c18] border border-slate-800/80">
              <div className="text-xs text-slate-400">Unique Classes</div>
              <div className="mt-1 font-mono text-lg font-semibold text-cyan-400 tabular-nums">
                {Object.keys(inspectData.dataset.labelDistribution).length}
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-[#060c18] border border-slate-800/80">
              <div className="text-xs text-slate-400">Missing Rows</div>
              <div className="mt-1 font-mono text-lg font-semibold text-amber-400 tabular-nums">
                {inspectData.dataset.missingCount}
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-[#060c18] border border-slate-800/80">
              <div className="text-xs text-slate-400">Exact Duplicates</div>
              <div className="mt-1 font-mono text-lg font-semibold text-amber-400 tabular-nums">
                {inspectData.dataset.duplicateCount}
              </div>
            </div>
          </div>

          {/* Class Balance & Version History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-300">Label Distribution</h4>
              {Object.entries(inspectData.dataset.labelDistribution).map(([lbl, count]) => {
                const pct =
                  inspectData.dataset.totalSamples > 0
                    ? (count / inspectData.dataset.totalSamples) * 100
                    : 0;
                return (
                  <div key={lbl} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono text-slate-200">{lbl}</span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {count} ({pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div className="h-full bg-cyan-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-cyan-400" />
                Dataset Version Lineage ({inspectData.versions.length})
              </h4>
              <div className="divide-y divide-slate-800/70 border border-slate-800/80 rounded-md bg-[#060c18] max-h-44 overflow-y-auto">
                {inspectData.versions.map((ver) => (
                  <div key={ver.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-mono text-cyan-400">v{ver.versionNumber}</span>
                      <span className="mx-2 text-slate-600">·</span>
                      <span className="text-slate-200">{ver.label}</span>
                    </div>
                    <div className="font-mono text-slate-400 tabular-nums">
                      {ver.sampleCount} rows · {formatDateTime(ver.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sample Preview Table */}
          {activeVersion && (
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-300">
                Sample Preview (Showing first 15 rows of Version {activeVersion.versionNumber})
              </h4>
              <div className="overflow-x-auto border border-slate-800/80 rounded-md">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#060c18] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Sample ID</th>
                      <th className="py-2.5 px-3 font-medium">Label</th>
                      <th className="py-2.5 px-3 font-medium">Text Content</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {activeVersion.samplesJson.slice(0, 15).map((sample) => (
                      <tr key={sample.id} className="hover:bg-slate-800/25">
                        <td className="py-2.5 px-3 font-mono text-cyan-400 whitespace-nowrap">
                          {sample.id}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-300 whitespace-nowrap">
                          {sample.label}
                        </td>
                        <td className="py-2.5 px-3 text-slate-200 max-w-xl truncate">
                          {sample.text}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-400 whitespace-nowrap">
                          {sample.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
