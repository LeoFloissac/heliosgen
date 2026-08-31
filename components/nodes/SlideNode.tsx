"use client";
import { useMemo, useState } from "react";
import { Handle, Position, NodeProps, Node } from "@xyflow/react";
import Image from "next/image";
import { useWorkflowStore, NodeData } from "@/lib/store";
import { useReadOnly } from "@/lib/readOnlyContext";
import GenerateButton from "@/components/nodes/GenerateButton";
import CornerResizer from "./CornerResizer";

type SlideNodeType = Node<NodeData, "slideNode">;

/**
 * Burns a carousel slide's text onto the image feeding its `image` handle, via
 * /api/compose-slide. The optional `asset` handle takes a brand image (badge,
 * logo, screenshot) that lands under the text.
 */
export default function SlideNode({ id, data, selected }: NodeProps<SlideNodeType>) {
  const readOnly = useReadOnly();
  const updateNodeData = useWorkflowStore((s) => s.updateNodeData);
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);

  const [busy, setBusy] = useState(false);

  const status = data.status ?? "idle";
  const title = (data.title as string) ?? "";
  const subtitle = (data.subtitle as string) ?? "";
  const hook = (data.hook as boolean) ?? false;
  const textPreset = data.textPreset as string | undefined;
  const slideUrl = data.slideUrl as string | undefined;

  /** URL of whatever is wired into a handle — image gen output or a dropped file. */
  const inputUrl = useMemo(() => {
    const pick = (handle: string) => {
      const edge = edges.find((e) => e.target === id && e.targetHandle === handle);
      if (!edge) return undefined;
      const src = nodes.find((n) => n.id === edge.source);
      return (src?.data.imageUrl ?? src?.data.r2Url) as string | undefined;
    };
    return { image: pick("image"), asset: pick("asset") };
  }, [edges, nodes, id]);

  const warnings = [
    ...(inputUrl.image ? [] : ["Connect an image"]),
    ...(title.trim() ? [] : ["Write a title"]),
  ];

  const compose = async () => {
    if (warnings.length > 0 || busy) return;
    setBusy(true);
    updateNodeData(id, { status: "running", errorMsg: undefined });
    try {
      const res = await fetch("/api/compose-slide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: inputUrl.image,
          assetUrl: inputUrl.asset,
          title,
          subtitle,
          hook,
          preset: textPreset,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `compose failed (${res.status})`);
      updateNodeData(id, { slideUrl: json.cdnUrl, imageUrl: json.cdnUrl, status: "done" });
    } catch (e: unknown) {
      updateNodeData(id, { status: "error", errorMsg: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const field = (value: string, onChange: (v: string) => void, placeholder: string, rows: number) => (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      readOnly={readOnly}
      rows={rows}
      className="nodrag nowheel"
      style={{
        width: "100%", resize: "none", padding: "6px 8px", borderRadius: "7px",
        background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
        color: "rgba(255,255,255,0.85)", fontSize: "12px", fontFamily: "inherit", outline: "none",
      }}
    />
  );

  return (
    <div
      style={{
        position: "relative", width: "100%", height: "100%",
        display: "flex", flexDirection: "column", gap: "8px", padding: "12px",
        borderRadius: "14px", background: "rgba(20,22,25,0.96)",
        border: `1px solid ${selected ? "rgba(45,212,191,0.5)" : "rgba(255,255,255,0.09)"}`,
      }}
    >
      <Handle
        type="target"
        position={Position.Left}
        id="image"
        style={{ top: "calc(50% - 16px)" }}
        className={`node-handle-icon node-handle-icon-resource${inputUrl.image ? " node-handle-connected" : ""}`}
        title="Image"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="asset"
        style={{ top: "calc(50% + 16px)" }}
        className={`node-handle-icon node-handle-icon-resource${inputUrl.asset ? " node-handle-connected" : ""}`}
        title="Brand asset (optional)"
      />
      <Handle
        type="source"
        position={Position.Right}
        style={{ top: "50%" }}
        className="node-handle-icon node-handle-icon-out-image"
        title="Slide output"
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: "11px", fontWeight: 600, color: "rgba(255,255,255,0.5)", letterSpacing: "0.05em" }}>
          {(data.label as string) ?? "SLIDE"}
        </span>
        <button
          onClick={() => updateNodeData(id, { hook: !hook })}
          disabled={readOnly}
          title="Opening slide: title only, centred"
          style={{
            fontSize: "10px", padding: "2px 7px", borderRadius: "5px", cursor: readOnly ? "default" : "pointer",
            border: `1px solid ${hook ? "rgba(45,212,191,0.35)" : "rgba(255,255,255,0.1)"}`,
            background: hook ? "rgba(45,212,191,0.12)" : "transparent",
            color: hook ? "rgba(94,234,212,0.95)" : "rgba(255,255,255,0.35)",
            fontFamily: "inherit", letterSpacing: "0.04em",
          }}
        >
          HOOK
        </button>
      </div>

      {field(title, (v) => updateNodeData(id, { title: v }), "Title", 2)}
      {!hook && field(subtitle, (v) => updateNodeData(id, { subtitle: v }), "Subtitle", 2)}

      {slideUrl && (
        <div style={{ position: "relative", flex: 1, minHeight: 0, borderRadius: "8px", overflow: "hidden" }}>
          <Image src={slideUrl} alt="slide" fill sizes="320px" style={{ objectFit: "contain" }} unoptimized />
        </div>
      )}

      {status === "error" && (
        <div style={{ fontSize: "10px", color: "rgba(248,113,113,0.9)", lineHeight: 1.4 }}>
          {(data.errorMsg as string) ?? "Compose failed"}
        </div>
      )}

      {!readOnly && (
        <GenerateButton
          onClick={compose}
          busy={busy || status === "running"}
          warningMessages={warnings}
        />
      )}

      <CornerResizer minWidth={260} minHeight={220} />
    </div>
  );
}
