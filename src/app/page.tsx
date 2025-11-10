export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-between p-8 bg-gradient-to-br from-blue-50 to-green-50">
      {/* Header */}
      <header className="w-full max-w-6xl py-6">
        <div className="flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-xl">GP</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-900">Guinée Pièces</h1>
          </div>
          <nav className="flex space-x-6">
            <button className="text-gray-600 hover:text-blue-600">Accueil</button>
            <button className="text-gray-600 hover:text-blue-600">Catégories</button>
            <button className="text-gray-600 hover:text-blue-600">Vendeurs</button>
            <button className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
              Connexion
            </button>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <section className="w-full max-w-6xl text-center py-16">
        <h1 className="text-5xl font-bold text-gray-900 mb-6">
          🚀 Bienvenue sur 
          <span className="text-blue-600"> Guinée Pièces</span>
        </h1>
        <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
          La première marketplace de pièces détachées en Guinée. 
          Prix fixes, qualité garantie, retrait sécurisé.
        </p>
        
        {/* Search Bar */}
        <div className="bg-white p-2 rounded-2xl shadow-lg max-w-2xl mx-auto mb-12">
          <div className="flex">
            <input 
              type="text" 
              placeholder="🔍 Rechercher une pièce, une référence..."
              className="flex-1 px-4 py-3 outline-none rounded-l-2xl"
            />
            <button className="bg-blue-600 text-white px-8 py-3 rounded-2xl hover:bg-blue-700">
              Rechercher
            </button>
          </div>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-4xl mx-auto">
          <div className="bg-white p-6 rounded-2xl shadow-md">
            <div className="text-3xl mb-4">🏷️</div>
            <h3 className="text-xl font-semibold mb-2">Prix Fixes</h3>
            <p className="text-gray-600">Pas de négociation, pas de mauvaise surprise</p>
          </div>
          
          <div className="bg-white p-6 rounded-2xl shadow-md">
            <div className="text-3xl mb-4">📱</div>
            <h3 className="text-xl font-semibold mb-2">QR Code Sécurisé</h3>
            <p className="text-gray-600">Retrait en magasin avec code unique</p>
          </div>
          
          <div className="bg-white p-6 rounded-2xl shadow-md">
            <div className="text-3xl mb-4">💳</div>
            <h3 className="text-xl font-semibold mb-2">Mobile Money</h3>
            <p className="text-gray-600">Paiement Orange Money & MTN</p>
          </div>
        </div>
      </section>

      {/* Vehicle Type Selector */}
      <section className="w-full max-w-6xl py-12">
        <h2 className="text-3xl font-bold text-center mb-8">🚗 Choisissez votre type de véhicule</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-2xl mx-auto">
          {[
            { icon: '🚗', label: 'Voiture', active: true },
            { icon: '🏍️', label: 'Moto', soon: true },
            { icon: '🚛', label: 'Camion', soon: true },
            { icon: '🚜', label: 'Engins', soon: true }
          ].map((vehicle, index) => (
            <div 
              key={index}
              className={`p-4 rounded-2xl text-center cursor-pointer transition-all ${
                vehicle.active 
                  ? 'bg-blue-600 text-white shadow-lg transform -translate-y-1' 
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <div className="text-2xl mb-2">{vehicle.icon}</div>
              <div className="font-semibold">{vehicle.label}</div>
              {vehicle.soon && <div className="text-xs mt-1 opacity-70">Bientôt</div>}
            </div>
          ))}
        </div>
      </section>
    </main>
  )
}