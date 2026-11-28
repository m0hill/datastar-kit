const rows = ["a", "b"]
const Cell = (props: { readonly children: string }) => <td>{props.children}</td>

export const nestingClean = (
  <main>
    <p>
      <span>inline</span>
    </p>
    <ul>
      <li>
        <ul>
          <li />
        </ul>
      </li>
    </ul>
    <table>
      <tbody>
        {rows.map((row) => (
          <tr>
            <Cell>{row}</Cell>
          </tr>
        ))}
      </tbody>
    </table>
  </main>
)
