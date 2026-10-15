from datetime import datetime
from rich.console import Console
from app.rummy import RobbersRummy

console = Console()

if __name__ == "__main__":
    console.clear()
    
    print()
    print("*"*53)
    print(f"***** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} *****")
    print("*"*53)
    print()
    
    # Run game
    game = RobbersRummy(num_players=1, num_ai_players=1)
    game.all_cards = game.create_deck()
    game.original_deck = game.all_cards.copy()
    game.deal_initial_hand()
    game.play_turn()
    print("Game over!")
    game.check_game_integrity()
