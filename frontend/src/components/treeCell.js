// Classes that draw the lines joining a task to its subtask rows
export const treeCell = (row) => {
  if (row.parent) {
    return { className: row.last ? "tp-tree tp-tree-last" : "tp-tree" };
  }

  return row.children ? { className: "tp-tree-parent" } : {};
};
