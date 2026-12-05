import { FinStory } from "@/components/FinStory";
import { getStoryGeo } from "@/lib/geo";
import { getStory } from "@/lib/story";

// Server component: runs at build time (static export), so `pg` never ships to the client.
export default async function Home() {
  const [story, geo] = await Promise.all([getStory(), getStoryGeo()]);
  return <FinStory story={story} geo={geo} />;
}
