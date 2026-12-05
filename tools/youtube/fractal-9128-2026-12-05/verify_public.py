"""Independently read public YouTube metadata without downloading media or using cookies."""
import argparse
from datetime import datetime, timezone
import html
import json
from pathlib import Path
import sys
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[3]
CHANNEL = "UCfSuKG2l-kwR5faL9TsStyg"
HANDLE = "binarydrummachinezerkalius"
sys.path.insert(0, str(ROOT.parent / "_scratch/youtube-verify-20261205"))


class QuietLog:
    def debug(self, message):
        pass

    def warning(self, message):
        pass

    def error(self, message):
        pass


def verify(identifier, title_file, destination):
    url = "https://www.youtube.com/watch?v=" + identifier
    title = title_file.read_text(encoding="utf-8").strip()
    result = {"id": identifier, "url": "https://youtu.be/" + identifier,
              "checkedUtc": datetime.now(timezone.utc).isoformat(), "mediaDownloaded": False,
              "cookiesUsed": False, "authenticatedApiUsed": False}
    try:
        from yt_dlp import YoutubeDL
        from yt_dlp.version import __version__
        result["ytDlpVersion"] = __version__
        with YoutubeDL({"quiet": True, "no_warnings": True, "skip_download": True,
                        "noplaylist": True, "ignore_no_formats_error": True,
                        "socket_timeout": 20, "retries": 1, "extractor_retries": 1,
                        "logger": QuietLog()}) as extractor:
            info = extractor.extract_info(url, download=False)
        if (info.get("id") != identifier or info.get("channel_id") != CHANNEL
                or html.unescape(info.get("title", "")).strip() != title):
            raise RuntimeError("Public metadata does not match the authorised uploaded video.")
        result.update(provider="yt-dlp", status="success", title=info["title"], channelId=info["channel_id"],
                      duration=info.get("duration"), availability=info.get("availability"))
    except Exception as error:
        result["ytDlpStatus"] = "failed"
        result["ytDlpErrorType"] = type(error).__name__
        # Official unauthenticated oEmbed is a metadata endpoint, not a media-download fallback.
        target = "https://www.youtube.com/oembed?" + urllib.parse.urlencode({"url": url, "format": "json"})
        request = urllib.request.Request(target, headers={"User-Agent": "Zerkalius-public-video-verification"})
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                data = json.load(response)
                code = response.status
            author_url = data.get("author_url", "")
            if (html.unescape(data.get("title", "")).strip() != title or
                    not (CHANNEL in author_url or HANDLE in author_url.lower())):
                raise RuntimeError("Public oEmbed metadata belongs to another video or channel.")
            result.update(provider="YouTube oEmbed", status="success", HTTP=code,
                          title=data["title"], author=data.get("author_name"), authorUrl=author_url)
        except Exception as public_error:
            result.update(provider="YouTube oEmbed", status="not-confirmed", errorType=type(public_error).__name__)
    destination.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False), flush=True)
    if result.get("status") != "success":
        raise RuntimeError("Independent public metadata verification is not yet confirmed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("identifier")
    parser.add_argument("title", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    verify(args.identifier, args.title, args.output)
