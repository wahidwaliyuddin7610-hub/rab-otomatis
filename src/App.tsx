import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { DashboardPage } from './components/DashboardPage';
import { MasterDatabasePage } from './components/MasterDatabasePage';
import { PdfTakeoffPage } from './components/PdfTakeoffPage';
import { VolumeCalculatorPage } from './components/VolumeCalculatorPage';
import { RabBuilderPage } from './components/RabBuilderPage';
import { MaterialRecapPage } from './components/MaterialRecapPage';
import { SCurvePage } from './components/SCurvePage';
import { PrintView } from './components/PrintView';

const AppContent: React.FC = () => {
  const { activePage } = useApp();

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'database':
        return <MasterDatabasePage />;
      case 'pdf-takeoff':
        return <PdfTakeoffPage />;
      case 'volume':
        return <VolumeCalculatorPage />;
      case 'rab':
        return <RabBuilderPage />;
      case 'materials':
        return <MaterialRecapPage />;
      case 'scurve':
        return <SCurvePage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <>
      <Layout>{renderPage()}</Layout>
      <PrintView />
    </>
  );
};

function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default App;
