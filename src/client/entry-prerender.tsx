import { renderToString } from "react-dom/server";
import { Route, Routes, StaticRouter } from "react-router-dom";
import { DocsPage } from "./pages/public/DocsPage";

export function renderDocRoute(url: string): string {
  return renderToString(
    <StaticRouter location={url}>
      <Routes>
        <Route path="/docs" element={<DocsPage />} />
        <Route path="/docs/:slug" element={<DocsPage />} />
      </Routes>
    </StaticRouter>,
  );
}
