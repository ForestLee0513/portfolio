import { getHomeContent } from "@/api/home/requests";
import Home from "@/components/screens/Home";

export const revalidate = 300;

export default async function Page() {
  const content = await getHomeContent();

  if (!content) {
    return (
      <p role="status" className="px-5 py-20 text-center text-muted-foreground">
        홈 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
      </p>
    );
  }

  return <Home content={content} />;
}
