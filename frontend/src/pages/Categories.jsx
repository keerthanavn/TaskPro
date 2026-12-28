

import { useEffect, useState } from "react";

import {
  Layout,
  Typography,
  Card,
  Button,
  Input,
  Space,
  Modal,
  Popconfirm,
  message,
  Table,
} from "antd";

import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  SearchOutlined,
  ReloadOutlined,
} from "@ant-design/icons";

import Sidebar from "../components/Sidebar";

import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../services/categoryService";

const { Content } = Layout;
const { Title, Text } = Typography;

function Categories() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [searchText, setSearchText] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);

  const [categoryName, setCategoryName] = useState("");
  
  // GET ALL CATEGORIES
  const fetchCategories = async () => {
    try {
      setLoading(true);

      const data = await getCategories();
      setCategories(data);

    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to load categories"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  // OPEN ADD MODAL
  const openAddModal = () => {
    setEditingCategory(null);
    setCategoryName("");
    
    setIsModalOpen(true);
  };

  // OPEN EDIT MODAL
  const handleEditCategory = (category) => {
    setEditingCategory(category);
    setCategoryName(category.name);
    
    setIsModalOpen(true);
  };

  // CREATE OR UPDATE CATEGORY
  const handleSaveCategory = async () => {
    if (!categoryName.trim()) {
      message.warning("Please enter a category name");
      return;
    }

    const categoryData = {
      name: categoryName.trim(),      
    };

    try {
      setSaving(true);

      if (editingCategory) {
  await updateCategory(
    editingCategory._id,
    categoryData
  );

  // Update the existing category in React state
  setCategories((previousCategories) =>
    previousCategories.map((item) =>
      item._id === editingCategory._id
        ? { ...item, ...categoryData }
        : item
    )
  );

  message.success("Category updated successfully");

} else {
  const response = await createCategory(categoryData);

  // Add the newly created category immediately
  setCategories((previousCategories) => [
    ...previousCategories,
    response.category
  ]);

  message.success("Category created successfully");
}
      setIsModalOpen(false);
      setEditingCategory(null);
      setCategoryName("");

      

    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to save category"
      );
    } finally {
      setSaving(false);
    }
  };

  // DELETE CATEGORY
  const handleDeleteCategory = async (categoryId) => {
    try {
      await deleteCategory(categoryId);

      message.success("Category deleted successfully");

      await fetchCategories();

    } catch (error) {
      message.error(
        error.response?.data?.detail || "Unable to delete category"
      );
    }
  };

  // SEARCH CATEGORIES
  const filteredCategories = categories.filter((category) =>
    category.name.toLowerCase().includes(searchText.toLowerCase())
  );

  // TABLE COLUMNS
  const columns = [
    {
      title: "S.No",
      key: "serialNumber",
      width: 65,
      render: (_, __, index) => index + 1,
    },
    {
      title: "Category Name",
      dataIndex: "name",
      key: "name",
      width: 200,
      render: (name) => (
        <Text strong style={{ color: "#33264F" }}>
          {name}
        </Text>
      ),
    },
    
    {
      title: "Actions",
      key: "actions",
      width: 100,
      render: (_, record) => (
        <Space>
          <Button
            type="text"
            icon={<EditOutlined />}
            style={{ color: "#8B6FD6" }}
            onClick={() => handleEditCategory(record)}
          />

          <Popconfirm
            title="Delete this category?"
            description="Are you sure you want to delete it?"
            onConfirm={() => handleDeleteCategory(record._id)}
            okText="Delete"
            cancelText="Cancel"
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Layout
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "row",
        background: "#FAF8FF",
      }}
    >
      <Sidebar />

      <Layout
        style={{
          flex: 1,
          minWidth: 0,
          background: "#FAF8FF",
        }}
      >
        <Content style={{ padding: 30 }}>

          {/* PAGE HEADER */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 16,
              marginBottom: 25,
            }}
          >
            <div>
              <Title
                level={2}
                style={{
                  margin: 0,
                  color: "#33264F",
                }}
              >
                Categories
              </Title>

              <Text type="secondary">
                Manage and organize your task categories.
              </Text>
            </div>

            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={openAddModal}
              style={{
                background: "#8B6FD6",
                height: 40,
              }}
            >
              Add Category
            </Button>
          </div>

          {/* CATEGORY COUNT */}
          <Card
            bordered={false}
            style={{
              borderRadius: 12,
              marginBottom: 25,
            }}
          >
            <Text type="secondary">Total Categories</Text>

            <Title
              level={2}
              style={{
                margin: "5px 0 0",
                color: "#8B6FD6",
              }}
            >
              {categories.length}
            </Title>
          </Card>

          {/* CATEGORY TABLE */}
          <Card
            bordered={false}
            style={{
              borderRadius: 16,
              boxShadow: "0 4px 15px rgba(0,0,0,0.04)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 16,
                marginBottom: 20,
              }}
            >
              <Title level={4} style={{ margin: 0 }}>
                Category List
              </Title>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
  <Button
    icon={<ReloadOutlined />}
    onClick={fetchCategories}
    loading={loading}
  >
    Refresh
  </Button>

  <Input
    placeholder="Search categories..."
    prefix={<SearchOutlined />}
    value={searchText}
    onChange={(e) => setSearchText(e.target.value)}
    allowClear
    style={{ flex: "1 1 180px", maxWidth: 250 }}
  />
</div>
            </div>

            <Table
              columns={columns}
              dataSource={filteredCategories}
              rowKey="_id"
              loading={loading}
              pagination={{
                pageSize: 10,
                showSizeChanger: false,
              }}
              locale={{
                emptyText: "No categories found",
              }}
              scroll={{ x: "max-content" }}
            />
          </Card>

          {/* ADD / EDIT MODAL */}
          <Modal
            title={
              editingCategory
                ? "Edit Category"
                : "Create New Category"
            }
            open={isModalOpen}
            onCancel={() => {
              setIsModalOpen(false);
              setEditingCategory(null);
            }}
            onOk={handleSaveCategory}
            confirmLoading={saving}
            okText={editingCategory ? "Update" : "Create"}
            okButtonProps={{
              style: { background: "#8B6FD6" },
            }}
          >
            <Space
              direction="vertical"
              style={{ width: "100%" }}
              size="middle"
            >
              <div>
                <Text strong>Category Name</Text>

                <Input
                  style={{ marginTop: 8 }}
                  placeholder="Enter category name"
                  value={categoryName}
                  onChange={(e) =>
                    setCategoryName(e.target.value)
                  }
                  maxLength={30}
                />
              </div>

              
            </Space>
          </Modal>

        </Content>
      </Layout>
    </Layout>
  );
}

export default Categories;
