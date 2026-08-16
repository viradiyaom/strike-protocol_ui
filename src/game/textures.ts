import * as THREE from 'three';

function makeCanvas(size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, count: number, alpha: number, dark: boolean) {
  for (let i = 0; i < count; i++) {
    const v = dark ? 0 : 255;
    ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

export function sandstoneTexture(): THREE.CanvasTexture {
  return makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#c9b18a';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, 900, 0.12, true);
    speckle(ctx, s, 600, 0.15, false);
    // horizontal block seams
    ctx.strokeStyle = 'rgba(90,70,45,0.35)';
    ctx.lineWidth = 2;
    for (let y = 0; y < s; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
      const off = (y / 64) % 2 === 0 ? 0 : 64;
      for (let x = off; x < s; x += 128) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 64); ctx.stroke();
      }
    }
  });
}

export function concreteTexture(): THREE.CanvasTexture {
  return makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#9b937f';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, 1400, 0.10, true);
    speckle(ctx, s, 800, 0.10, false);
    ctx.strokeStyle = 'rgba(60,55,45,0.4)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= s; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(s, i); ctx.stroke();
    }
    // cracks
    ctx.strokeStyle = 'rgba(70,65,55,0.3)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      let x = Math.random() * s, y = Math.random() * s;
      ctx.moveTo(x, y);
      for (let j = 0; j < 5; j++) {
        x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

export function crateTexture(): THREE.CanvasTexture {
  return makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(0, 0, s, s);
    // planks
    for (let y = 0; y < s; y += 42) {
      ctx.fillStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.08})`;
      ctx.fillRect(0, y, s, 42);
      ctx.strokeStyle = 'rgba(40,25,10,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke();
    }
    speckle(ctx, s, 500, 0.15, true);
    // grain
    ctx.strokeStyle = 'rgba(60,40,20,0.25)';
    for (let i = 0; i < 40; i++) {
      const y = Math.random() * s;
      ctx.beginPath(); ctx.moveTo(0, y + Math.random() * 4); ctx.lineTo(s, y - Math.random() * 4); ctx.stroke();
    }
    // frame
    ctx.strokeStyle = 'rgba(45,30,15,0.9)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, s - 10, s - 10);
  });
}
