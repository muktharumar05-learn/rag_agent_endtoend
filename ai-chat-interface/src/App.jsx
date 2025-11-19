import React, { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ConfigProvider, Typography, App as AntdApp } from "antd";
import { Layout } from "antd";
import { MedicineBoxOutlined } from "@ant-design/icons";
import FileUploadSection from "./components/FileUploadSection";
import ChatInterface from "./components/ChatInterface";
import PDFHighlighter from "./components/PDFHighlighter";
import "./App.css";

const { Content } = Layout;
const { Title } = Typography;

const queryClient = new QueryClient();

const theme = {
  token: {
    colorPrimary: "#eeeffa",
    colorBgBase: "#1A1A1A",
    colorTextBase: "#FFFFFF",
    colorBorder: "#333333",
    borderRadius: 8,
    fontFamily:
      'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  },
  components: {
    Button: {
      borderRadius: 6,
      fontWeight: 600,
    },
    Input: {
      borderRadius: 6,
    },
    Card: {
      borderRadius: 8,
    },
  },
};

function App() {
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [sidebarView, setSidebarView] = useState("upload"); // 'upload' or 'pdf-highlighter'
  const [selectedSource, setSelectedSource] = useState(null);
  const [highlightText, setHighlightText] = useState("");

  const handleFileSelect = (files) => {
    setSelectedFiles(files);
  };

  const handleCitationClick = (source, textToHighlight) => {
    console.log(source, textToHighlight);
    setSelectedSource(source);
    setHighlightText(textToHighlight);
    setSidebarView("pdf-highlighter");
  };

  const handleBackToUpload = () => {
    setSidebarView("upload");
    setSelectedSource(null);
    setHighlightText("");
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={theme}>
        <AntdApp>
          <Layout
            style={{
              minHeight: "100vh",
              background: "#eeeffa",
              margin: 0,
              padding: 0,
            }}
          >
            <Content style={{ padding: "0", margin: 0 }}>
              <div style={{ padding: "24px 24px 0 24px" }}>
                <Title
                  level={2}
                  style={{
                    margin: 0,
                    color: "#333333",
                    fontWeight: 600,
                    fontSize: "24px",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <MedicineBoxOutlined
                    style={{ color: "#333333", fontSize: "28px" }}
                  />
                  Pharma Agent
                </Title>
              </div>
              <div className="app-container">
                <div
                  className={`file-upload-section ${
                    sidebarView === "pdf-highlighter"
                      ? "pdf-highlighter-active"
                      : ""
                  }`}
                >
                  {sidebarView === "upload" ? (
                    <FileUploadSection
                      onFileSelect={handleFileSelect}
                      selectedFiles={selectedFiles}
                    />
                  ) : (
                    <PDFHighlighter
                      selectedSource={selectedSource}
                      highlightText={highlightText}
                      onBack={handleBackToUpload}
                    />
                  )}
                </div>
                <div
                  className={`chat-section ${
                    sidebarView === "pdf-highlighter"
                      ? "pdf-highlighter-active"
                      : ""
                  }`}
                >
                  <ChatInterface
                    selectedFiles={selectedFiles}
                    onCitationClick={handleCitationClick}
                  />
                </div>
              </div>
            </Content>
          </Layout>
        </AntdApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}

export default App;
