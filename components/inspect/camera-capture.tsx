"use client";

import { useEffect, useRef, useState } from "react";

type Shot = { blob: Blob; url: string };

export function CameraCapture({
  onAccept,
  onCancel,
}: {
  onAccept: (blob: Blob) => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [shot, setShot] = useState<Shot | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        if (!cancelled) setReady(true);
      } catch {
        if (!cancelled) {
          setError(
            "เปิดกล้องไม่ได้ กรุณาอนุญาตการใช้กล้อง หรือเปิดเว็บในเบราว์เซอร์ปกติ (ไม่ใช่ใน LINE)",
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [attempt]);

  useEffect(() => {
    return () => {
      if (shot) URL.revokeObjectURL(shot.url);
    };
  }, [shot]);

  function capture() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !video.videoWidth) return;

    const maxWidth = 1280;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setShot({ blob, url: URL.createObjectURL(blob) });
      },
      "image/jpeg",
      0.82,
    );
  }

  function retake() {
    if (shot) URL.revokeObjectURL(shot.url);
    setShot(null);
    setError("");
    setReady(false);
    setAttempt((value) => value + 1);
  }

  return (
    <div className="camera-overlay" role="dialog" aria-modal="true" aria-label="ถ่ายรูปหลักฐาน">
      <div className="camera-head">
        <button className="camera-close" type="button" onClick={onCancel} aria-label="ปิดกล้อง">
          ×
        </button>
        <span>ถ่ายรูปหลักฐาน</span>
      </div>

      <div className="camera-body">
        {shot ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="camera-shot" src={shot.url} alt="รูปที่ถ่ายไว้" />
        ) : (
          <video ref={videoRef} className="camera-video" playsInline muted />
        )}

        {!shot && !ready && !error ? <p className="camera-hint">กำลังเปิดกล้อง...</p> : null}
        {error ? (
          <p className="camera-hint" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <div className="camera-actions">
        {shot ? (
          <>
            <button className="btn btn-outline" type="button" onClick={retake}>
              ถ่ายใหม่
            </button>
            <button className="btn btn-primary" type="button" onClick={() => onAccept(shot.blob)}>
              ใช้รูปนี้
            </button>
          </>
        ) : (
          <button className="btn btn-primary" type="button" onClick={capture} disabled={!ready}>
            ถ่ายรูป
          </button>
        )}
      </div>

      <canvas ref={canvasRef} hidden />
    </div>
  );
}
