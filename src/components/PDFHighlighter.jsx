/* eslint-disable react-hooks/exhaustive-deps */
import React, { useState, useEffect } from "react";
import { Button, Typography, Spin } from "antd";
import { ArrowLeftOutlined, FileOutlined } from "@ant-design/icons";
import {
  getPDFFromFileSystem,
  getAllPDFsFromFileSystem,
} from "../utils/fileSystem";
import { Worker, Viewer } from "@react-pdf-viewer/core";
import { searchPlugin } from "@react-pdf-viewer/search";
import "@react-pdf-viewer/core/lib/styles/index.css";
import "@react-pdf-viewer/highlight/lib/styles/index.css";
import "@react-pdf-viewer/search/lib/styles/index.css";

const highlightStyles = `
  .rpv-search__highlight {
    background-color: #FFEB3B !important;
    color: #000 !important;
    font-weight: bold !important;
    padding: 1px 2px !important;
    border-radius: 2px !important;
  }
`;

if (typeof document !== "undefined") {
  const styleElement = document.createElement("style");
  styleElement.textContent = highlightStyles;
  document.head.appendChild(styleElement);
}

const { Title, Text } = Typography;

const PDFHighlighter = ({ selectedSource, onBack, highlightText }) => {
  const [loading, setLoading] = useState(false);
  const [pdfDataUrl, setPdfDataUrl] = useState("");
  const [isPdfReady, setIsPdfReady] = useState(false);
  const [hasHighlighted, setHasHighlighted] = useState(false);

  const searchPluginInstance = searchPlugin();
  const {
    highlight: searchHighlight,
    clearHighlights: clearSearchHighlights,
    setTargetPages,
  } = searchPluginInstance;

  const extractKeyPhrases = (text) => {
    const phrases = [];

    text.split("\n").forEach((line) => {
      if (line.trim().length > 0) {
        phrases.push(line.trim());
      }
    });
    return phrases;
  };
  const splitDotSeperated = (text) => {
    const phrases = [];

    text.split(".").forEach((line, index) => {
      if (line.trim().length > 0 && index === 0) {
        phrases.push(line.trim());
      }
    });
    return phrases;
  };
  const addHighlight = async (text) => {
    try {
      clearSearchHighlights();
      if (setTargetPages) {
        setTargetPages(0);
      }
      let matches = [];
      let dotSeperatedMatches = [];
      const keyPhrases = extractKeyPhrases(text);
      const allMatches = [];

      for (const phrase of keyPhrases) {
        try {
          const phraseMatches = await searchHighlight([phrase]);
          if (phraseMatches.length === 0) {
            const dotSeperatedStrings = splitDotSeperated(phrase);
            for (const dotSeperatedString of dotSeperatedStrings) {
              const dotSeperatedStringMatches = await searchHighlight([
                dotSeperatedString,
              ]);
              if (dotSeperatedStringMatches.length > 0) {
                dotSeperatedMatches.push(...dotSeperatedStringMatches);
              }
            }
          }
          if (phraseMatches && phraseMatches.length > 0) {
            allMatches.push(...phraseMatches);
          }
        } catch {
          console.error("Error highlighting text");
        }
      }

      matches = [...allMatches, ...dotSeperatedMatches];
      const matchesByPage = {};
      console.log("matches", matches);
      matches.flat().forEach((match) => {
        if (!matchesByPage[match.pageIndex]) {
          matchesByPage[match.pageIndex] = [];
        }
        matchesByPage[match.pageIndex].push(match);
      });
      matches = Object.keys(matchesByPage).map(
        (pageIndex) => matchesByPage[pageIndex]
      );
      const lowStartindex = matches
        .flat()
        .reduce((min, match) => Math.min(min, match.startIndex), Infinity);
      const highEndindex = matches
        .flat()
        .reduce((max, match) => Math.max(max, match.endIndex), -Infinity);
      const flatMatches = matches.flat();
      const pageIndexCount = flatMatches.reduce((acc, match) => {
        acc[match.pageIndex] = (acc[match.pageIndex] || 0) + 1;
        return acc;
      }, {});

      const mostFrequentPageIndex = Object.entries(pageIndexCount).reduce(
        (maxEntry, currEntry) =>
          currEntry[1] > maxEntry[1] ? currEntry : maxEntry,
        [null, -Infinity]
      )[0];

      const chosenMatch = flatMatches.find(
        (match) => match.pageIndex === Number(mostFrequentPageIndex)
      );
      const pageText = chosenMatch.pageText;
      const searchString = pageText.slice(lowStartindex, highEndindex).trim();
      console.log("searchString", searchString);
      if (searchString.length > 0) {
        searchHighlight([searchString]);
      }
    } catch (error) {
      console.error("Error highlighting text:", error);
    }
  };

  useEffect(() => {
    if (selectedSource) {
      loadFullPdfContent();
    }
  }, [selectedSource]);

  useEffect(() => {
    hasHighlighted && setHasHighlighted(false);
  }, [highlightText]);

  useEffect(() => {
    if (highlightText && isPdfReady && !hasHighlighted) {
      setTimeout(() => {
        try {
          addHighlight(highlightText);
        } catch (error) {
          console.error("Highlight failed:", error);
        }
      }, 500);
    }
  }, [highlightText, isPdfReady, hasHighlighted]);

  const loadFullPdfContent = async () => {
    if (!selectedSource) return;

    setLoading(true);
    try {
      let filename;
      if (typeof selectedSource === "object") {
        filename = selectedSource.filename;

        if (!filename) {
          filename =
            selectedSource.document_id || selectedSource.metadata?.filename;
        }
      } else {
        filename = selectedSource;
      }

      if (!filename) {
        throw new Error("No filename found in selectedSource");
      }

      const pdfData = await getPDFFromFileSystem(filename);

      if (pdfData && (pdfData.buffer || pdfData.data)) {
        // Use either buffer or data property
        const pdfBuffer = pdfData.buffer || pdfData.data;

        // Create data URL from buffer
        const pdfBlob = new Blob([pdfBuffer], { type: "application/pdf" });
        const dataUrl = URL.createObjectURL(pdfBlob);
        setPdfDataUrl(dataUrl);
        setIsPdfReady(true);
      } else {
        // Try to get all PDFs to see what's available
        try {
          const allPDFs = await getAllPDFsFromFileSystem();

          // Try to find a PDF by filename or similar name
          const matchingPDF = allPDFs.find(
            (pdf) =>
              pdf.filename === filename ||
              pdf.filename?.toLowerCase().includes(filename.toLowerCase()) ||
              filename.toLowerCase().includes(pdf.filename?.toLowerCase())
          );

          if (matchingPDF) {
            const pdfData = await getPDFFromFileSystem(matchingPDF.id);
            if (pdfData && (pdfData.buffer || pdfData.data)) {
              // Use either buffer or data property
              const pdfBuffer = pdfData.buffer || pdfData.data;

              // Create data URL from buffer
              const pdfBlob = new Blob([pdfBuffer], {
                type: "application/pdf",
              });
              const dataUrl = URL.createObjectURL(pdfBlob);
              setPdfDataUrl(dataUrl);
              setIsPdfReady(true);
              return;
            }
          }
        } catch  {
          // Error checking available PDFs
        }

        throw new Error(
          `Could not read PDF file from filesystem. Filename: ${filename}, Data: ${
            pdfData ? "Received but no buffer/data" : "No data received"
          }`
        );
      }
    } catch {
      // Error loading PDF content
    } finally {
      setLoading(false);
    }
  };

  const handleBackClick = () => {
    onBack();
  };

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          padding: "20px",
        }}
      >
        <Spin size="large" />
        <Text style={{ marginTop: "16px" }}>Loading PDF...</Text>
      </div>
    );
  }

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div
        style={{
          padding: "16px",
          borderBottom: "1px solid #f0f0f0",
          display: "flex",
          alignItems: "center",
          gap: "12px",
        }}
      >
        <Button
          icon={<ArrowLeftOutlined />}
          onClick={handleBackClick}
          type="text"
          style={{ color: "#333333" }}
        >
        </Button>
        <Title level={4} style={{ margin: 0, color: "#333333" }}>
          {selectedSource.filename}
        </Title>
      </div>
      <div style={{ flex: 1, overflow: "hidden" }}>
        {pdfDataUrl && isPdfReady ? (
          <div style={{ height: "100%", width: "100%" }}>
            <Worker workerUrl="https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js">
              <Viewer
                fileUrl={pdfDataUrl}
                plugins={[searchPluginInstance]}
                onDocumentLoad={(e) => {
                  e.file.data && setIsPdfReady(true);
                }}
                defaultScale={1.2}
              />
            </Worker>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              padding: "20px",
            }}
          >
            <FileOutlined
              style={{ fontSize: "48px", color: "#ccc", marginBottom: "16px" }}
            />
            <Text>PDF not available for viewing</Text>
          </div>
        )}
      </div>
    </div>
  );
};

export default PDFHighlighter;
