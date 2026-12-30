export const NO_FILTERS = { status: "All", category: "All", priority: "All" };

export const matchesFilters = (task, filters) =>
  (filters.status === "All" || task.status === filters.status) &&
  (filters.category === "All" || task.category_id === filters.category) &&
  (filters.priority === "All" || task.priority === filters.priority);
