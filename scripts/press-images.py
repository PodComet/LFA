"""Local FLUX.2 klein jobs. No network unless a job explicitly allows download."""
import argparse
import json
import os
import time
from pathlib import Path


def run(job):
    if all(Path(item["output"]).exists() and not item.get("force") for item in job["images"]):
        results = [{"output": item["output"], "cached": True} for item in job["images"]]
        for result in results:
            print(json.dumps(result), flush=True)
        return {"images": results, "totalSeconds": 0, "loadSeconds": 0}
    import torch
    from diffusers import Flux2KleinPipeline
    from PIL import Image

    if not torch.cuda.is_available():
        raise RuntimeError("Local press photos require CUDA-enabled PyTorch and an NVIDIA GPU")
    started = time.perf_counter()
    pipe = Flux2KleinPipeline.from_pretrained(
        job.get("model", "black-forest-labs/FLUX.2-klein-4B"),
        torch_dtype=torch.bfloat16,
        cache_dir=job.get("cacheDir"),
        local_files_only=not job.get("allowDownload", False),
    )
    pipe.enable_model_cpu_offload()
    pipe.vae.enable_tiling()
    loaded = time.perf_counter()
    results = []
    for item in job["images"]:
        output = Path(item["output"]).resolve()
        output.parent.mkdir(parents=True, exist_ok=True)
        if output.exists() and not item.get("force"):
            results.append({"output": str(output), "cached": True})
            continue
        kwargs = {}
        if item.get("references"):
            kwargs["image"] = [Image.open(p).convert("RGB") for p in item["references"]]
        before = time.perf_counter()
        torch.cuda.reset_peak_memory_stats()
        image = pipe(
            prompt=item["prompt"],
            height=item.get("height", 768),
            width=item.get("width", 768),
            num_inference_steps=4,
            guidance_scale=1.0,
            generator=torch.Generator(device="cuda").manual_seed(item["seed"]),
            **kwargs,
        ).images[0]
        temp = output.with_suffix(".tmp.png")
        image.save(temp)
        os.replace(temp, output)
        result = {"output": str(output), "seed": item["seed"], "seconds": round(time.perf_counter() - before, 2), "peakGpuGB": round(torch.cuda.max_memory_allocated() / 2**30, 2)}
        results.append(result)
        print(json.dumps(result), flush=True)
    summary = {"model": job.get("model", "black-forest-labs/FLUX.2-klein-4B"), "loadSeconds": round(loaded - started, 2), "totalSeconds": round(time.perf_counter() - started, 2), "device": torch.cuda.get_device_name(0), "images": results}
    if job.get("resultFile"):
        Path(job["resultFile"]).write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--job", required=True)
    args = parser.parse_args()
    run(json.loads(Path(args.job).read_text(encoding="utf-8-sig")))
