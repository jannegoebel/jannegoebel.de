import type { ResolvedTableBlock } from "./schema.ts";

/** In its own box, which scrolls sideways on narrow screens instead of the page. */
export function TableView({ block }: { block: ResolvedTableBlock }) {
  return (
    <div data-scroll-x="" className="w-full overflow-x-auto">
      <table className="w-full border-collapse normal-case">
        <thead>
          <tr className="border-b-2 border-orange-600">
            {block.head.map((cell, index) => (
              <th key={index} className="p-2 text-start text-lg/7 text-accent-ink">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="even:bg-card/50">
              {row.map((cell, index) => (
                <td key={index} className="px-2 py-1 text-start text-lg/7">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
