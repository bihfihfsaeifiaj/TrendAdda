
const CATEGORIES = {
  "1": "Film & Animation",
  "10": "Music",
  "17": "Sports",
  "20": "Gaming",
  "22": "Creators",
  "23": "Entertainment",
  "24": "Entertainment",
  "25": "News",
  "26": "Fashion & Lifestyle",
  "27": "Education",
  "28": "Technology"
};

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({
      error: "GET requests only"
    });
  }

  const youtubeKey = process.env.YOUTUBE_API_KEY;
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SECRET_KEY;

  if (!youtubeKey || !supabaseUrl || !supabaseKey) {
    return res.status(500).json({
      success: false,
      error: "Missing server environment variables."
    });
  }

  try {
    // 1. Fetch popular Indian YouTube videos
    const url = new URL(
      "https://youtube.googleapis.com/youtube/v3/videos"
    );

    url.search = new URLSearchParams({
      part: "snippet,statistics",
      chart: "mostPopular",
      regionCode: "IN",
      maxResults: "20"
    }).toString();

    const ytResponse = await fetch(url, {
      headers: {
        "X-Goog-Api-Key": youtubeKey
      }
    });

    const ytData = await ytResponse.json();

    if (!ytResponse.ok) {
      throw new Error(
        ytData.error?.message || "YouTube API failed"
      );
    }

    const fetchedAt = new Date().toISOString();

    // 2. Normalize the YouTube results
    const items = (ytData.items || []).map(video => {
      const publishedAt = video.snippet.publishedAt;
      const views = Number(
        video.statistics?.viewCount || 0
      );

      const ageHours = publishedAt
        ? Math.max(
            1,
            (Date.now() - Date.parse(publishedAt)) / 3600000
          )
        : 168;

      const popularity = Math.min(
        75,
        Math.round(Math.log10(views + 1) * 9)
      );

      const freshness = Math.max(
        0,
        25 - Math.round(ageHours / 8)
      );

      const categoryId = String(
        video.snippet.categoryId || ""
      );

      return {
        id: video.id,
        title: video.snippet.title,
        categoryId,
        category: CATEGORIES[categoryId] || "Trending",
        description: (
          video.snippet.description || ""
        ).slice(0, 300),
        sourceName: "YouTube",
        sourceUrl:
          "https://www.youtube.com/watch?v=" + video.id,
        thumbnailUrl:
          video.snippet.thumbnails?.medium?.url || "",
        viewCount: views,
        publishedAt,
        trendScore: Math.min(
          100,
          popularity + freshness
        )
      };
    });

    // 3. Prepare database records
    const rows = items.map(item => ({
      source: "YouTube",
      source_item_id: String(item.id),
      title: item.title,
      description: item.description,
      category: item.category,
      source_url: item.sourceUrl,
      thumbnail_url: item.thumbnailUrl || null,
      region: "IN",
      trend_score: item.trendScore,
      status: "active",
      published_at: item.publishedAt,
      last_seen_at: fetchedAt,
      updated_at: fetchedAt,
      raw_metadata: {
        categoryId: item.categoryId,
        viewCount: item.viewCount,
        source: "YouTube",
        region: "IN"
      }
    }));

    // 4. Save or update records in Supabase
    if (rows.length > 0) {
      const dbUrl =
        supabaseUrl.replace(/\/+$/, "") +
        "/rest/v1/trends?on_conflict=source,source_item_id";

      const dbResponse = await fetch(dbUrl, {
        method: "POST",
        headers: {
          "apikey": supabaseKey,
          "Content-Type": "application/json",
          "Prefer":
            "resolution=merge-duplicates,return=minimal"
        },
        body: JSON.stringify(rows)
      });

      const dbError = await dbResponse.text();

      if (!dbResponse.ok) {
        console.error("Supabase sync error:", dbError);

        return res.status(502).json({
          success: false,
          error: "Database sync failed. Check Vercel logs."
        });
      }
    }

    // 5. Return feed to website
    res.setHeader(
      "Cache-Control",
      "s-maxage=1800, stale-while-revalidate=3600"
    );

    return res.status(200).json({
      success: true,
      source: "YouTube",
      region: "IN",
      fetchedAt,
      saved: rows.length,
      items
    });

  } catch (error) {
    console.error("TrendAdda sync error:", error);

    return res.status(500).json({
      success: false,
      error: "Trend discovery or database sync failed."
    });
  }
};
